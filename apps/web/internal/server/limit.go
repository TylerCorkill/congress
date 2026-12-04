package server

import (
	"fmt"
	"log"
	"math"
	"net"
	"net/http"
	"net/netip"
	"os"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"sync"
	"time"
)

// Rate limiting for the API routes, in memory. The proxy is a public API (browsers
// and the native apps call it), and every uncached request spends the congress.gov
// key's 5,000 requests an hour. Token buckets:
//
//   - requests, per client address: every API request, cached or not (API_RATE_LIMIT
//     a minute, default 600). Cache hits are a disk read, so this only stops floods.
//   - upstream, per client address: requests that miss the cache and go to
//     congress.gov or senate.gov (API_UPSTREAM_LIMIT an hour, default 1000), taken
//     just before the fetch.
//   - upstream, all clients together (API_UPSTREAM_LIMIT_TOTAL an hour, default
//     4000): a backstop that keeps some of the key's hour for everyone else (and the
//     fingerprint builds, which aren't counted) when many addresses, or a spoofed
//     X-Forwarded-For, get past the per-address limits.
//
// Each bucket starts full (its whole minute or hour may be spent at once) and refills
// evenly. 0 turns a bucket off. Over a limit the route answers 429 {error} with
// Retry-After, which the client's rate-limit banner reads.
//
// The client address: the Go process sits behind next start, which connects over
// loopback and passes X-Forwarded-For on as it arrived, or sets it to the socket's
// address when there is none. So the connection's address is used unless it's a
// trusted proxy (API_TRUSTED_PROXIES, comma-separated IPs or CIDRs, default loopback,
// i.e. Next itself); then X-Forwarded-For is read from the right, skipping trusted
// hops. Next doesn't append to a client's own X-Forwarded-For, so when next start
// faces the internet directly a client can pick its address; deploy it behind a
// reverse proxy that appends the client's address (nginx $proxy_add_x_forwarded_for,
// most load balancers and CDNs), and add the addresses of any hops in front of that
// one to API_TRUSTED_PROXIES. IPv6 clients are limited per /64.
//
// The state is per process: one for next start, one per route under next dev.

type bucket struct {
	tokens float64
	at     time.Time
}

// take refills b at rate tokens a second up to burst and spends one, or returns how
// long until one is available.
func (b *bucket) take(now time.Time, rate, burst float64) (time.Duration, bool) {
	if b.at.IsZero() {
		b.tokens = burst
	} else {
		b.tokens = math.Min(burst, b.tokens+now.Sub(b.at).Seconds()*rate)
	}
	b.at = now
	if b.tokens >= 1 {
		b.tokens--
		return 0, true
	}
	return time.Duration((1 - b.tokens) / rate * float64(time.Second)), false
}

// full reports whether b has refilled since its last use, so it can be forgotten.
func (b *bucket) full(now time.Time, rate, burst float64) bool {
	return b.at.IsZero() || b.tokens+now.Sub(b.at).Seconds()*rate >= burst
}

type limit struct {
	rate, burst float64 // tokens a second, bucket size; burst 0 means unlimited
}

func limitFromEnv(name string, def int, per time.Duration) limit {
	n := def
	if s := strings.TrimSpace(os.Getenv(name)); s != "" {
		v, err := strconv.Atoi(s)
		if err != nil || v < 0 {
			log.Printf("%s=%q is not a whole number; using %d", name, s, def)
		} else {
			n = v
		}
	}
	return limit{float64(n) / per.Seconds(), float64(n)}
}

func (l limit) off() bool { return l.burst == 0 }

type visitorState struct {
	requests, upstream bucket
	limitedLogged      time.Time
}

var (
	requestLimit, upstreamLimit, totalLimit limit
	trustedProxies                          []netip.Prefix

	limitMu       sync.Mutex
	visitors      = map[string]*visitorState{}
	totalUpstream bucket
	lastSweep     time.Time
)

func init() { loadLimits() }

// loadLimits reads the limits and trusted proxies from the environment.
func loadLimits() {
	requestLimit = limitFromEnv("API_RATE_LIMIT", 600, time.Minute)
	upstreamLimit = limitFromEnv("API_UPSTREAM_LIMIT", 1000, time.Hour)
	totalLimit = limitFromEnv("API_UPSTREAM_LIMIT_TOTAL", 4000, time.Hour)
	trustedProxies = parsePrefixes(os.Getenv("API_TRUSTED_PROXIES"))
}

func parsePrefixes(s string) []netip.Prefix {
	if strings.TrimSpace(s) == "" {
		s = "127.0.0.0/8,::1/128"
	}
	var out []netip.Prefix
	for _, f := range strings.Split(s, ",") {
		f = strings.TrimSpace(f)
		if f == "" {
			continue
		}
		if p, err := netip.ParsePrefix(f); err == nil {
			out = append(out, p.Masked())
		} else if a, err := netip.ParseAddr(f); err == nil {
			out = append(out, netip.PrefixFrom(a.Unmap(), a.Unmap().BitLen()))
		} else {
			log.Printf("API_TRUSTED_PROXIES: ignoring %q (not an IP or CIDR)", f)
		}
	}
	return out
}

func trusted(a netip.Addr) bool {
	return slices.ContainsFunc(trustedProxies, func(p netip.Prefix) bool { return p.Contains(a) })
}

// ClientAddr is the address a request is limited by (see above).
func ClientAddr(r *http.Request) netip.Addr {
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		host = r.RemoteAddr
	}
	addr, err := netip.ParseAddr(host)
	if err != nil {
		return netip.Addr{}
	}
	addr = addr.Unmap()
	if !trusted(addr) {
		return addr
	}
	// Every X-Forwarded-For header, joined, read from the nearest hop back.
	hops := strings.Split(strings.Join(r.Header.Values("X-Forwarded-For"), ","), ",")
	for i := len(hops) - 1; i >= 0; i-- {
		a, err := netip.ParseAddr(strings.TrimSpace(hops[i]))
		if err != nil {
			break // garbage: stop at the last address we could trust
		}
		addr = a.Unmap()
		if !trusted(addr) {
			break
		}
	}
	return addr
}

func visitorKey(a netip.Addr) string {
	if !a.IsValid() {
		return "unknown"
	}
	if a.Is6() {
		p, _ := a.Prefix(64)
		return p.String()
	}
	return a.String()
}

// Visitor is one API request's client: its limit key and X-Congress-Client.
type Visitor struct {
	key    string
	client string
	// upstream counts this request's uncached fetches, for the client stats.
	upstream int
}

// Upstream spends one of the visitor's upstream tokens before an uncached fetch, or
// returns a 429. A nil Visitor (server-side work such as the fingerprint build) is
// never limited.
func (v *Visitor) Upstream() error {
	if v == nil {
		return nil
	}
	v.upstream++
	return v.take(func(s *visitorState) *bucket { return &s.upstream }, upstreamLimit, "uncached requests", true)
}

// take spends a token from one of the visitor's buckets (and, for an upstream
// fetch, from the all-clients bucket too), or returns a 429.
func (v *Visitor) take(which func(*visitorState) *bucket, l limit, what string, total bool) error {
	total = total && !totalLimit.off()
	if l.off() && !total {
		return nil
	}
	t := now()
	limitMu.Lock()
	defer limitMu.Unlock()
	sweep(t)
	s := visitors[v.key]
	if s == nil {
		s = &visitorState{}
		visitors[v.key] = s
	}
	b := which(s)
	if !l.off() {
		if wait, ok := b.take(t, l.rate, l.burst); !ok {
			return v.refuse(s, t, wait, fmt.Sprintf("too many %s from this address", what))
		}
	}
	if total {
		if wait, ok := totalUpstream.take(t, totalLimit.rate, totalLimit.burst); !ok {
			if !l.off() {
				b.tokens++ // not spent after all
			}
			return v.refuse(s, t, wait, "the server's hourly budget of congress.gov requests is spent")
		}
	}
	return nil
}

func (v *Visitor) refuse(s *visitorState, now time.Time, wait time.Duration, why string) error {
	secs := max(1, int(math.Ceil(wait.Seconds())))
	if now.Sub(s.limitedLogged) > time.Minute {
		s.limitedLogged = now
		log.Printf("rate limit: %s (%s): %s; retry in %ds", v.key, v.label(), why, secs)
	}
	countLimited(v.label())
	return &HttpError{
		Status:     http.StatusTooManyRequests,
		Message:    fmt.Sprintf("Rate limit hit: %s (try again in %ds).", why, secs),
		RetryAfter: strconv.Itoa(secs),
	}
}

// sweep forgets visitors whose buckets have refilled, at most once a minute.
func sweep(now time.Time) {
	if now.Sub(lastSweep) < time.Minute {
		return
	}
	lastSweep = now
	for k, s := range visitors {
		if s.requests.full(now, requestLimit.rate, requestLimit.burst) && s.upstream.full(now, upstreamLimit.rate, upstreamLimit.burst) {
			delete(visitors, k)
		}
	}
}

// admit makes the request's Visitor and spends one request token.
func admit(r *http.Request) (*Visitor, error) {
	v := &Visitor{key: visitorKey(ClientAddr(r)), client: clientID(r.Header.Get("X-Congress-Client"))}
	return v, v.take(func(s *visitorState) *bucket { return &s.requests }, requestLimit, "requests", false)
}

// X-Congress-Client values are logged and counted, so keep them short and plain.
var clientIDChars = regexp.MustCompile(`[^A-Za-z0-9._/+-]`)

func clientID(h string) string {
	h = clientIDChars.ReplaceAllString(strings.TrimSpace(h), "")
	if len(h) > 40 {
		h = h[:40]
	}
	return h
}

func (v *Visitor) label() string {
	if v.client == "" {
		return "web"
	}
	return v.client
}

// Request counts per X-Congress-Client ("web" without one), logged every
// clientStatsEvery when there were any, so app traffic can be told apart from the web's.
type clientCounts struct{ requests, upstream, limited int }

const (
	clientStatsEvery = 10 * time.Minute
	maxClientIDs     = 50 // past this, new IDs count as "other"
)

var (
	statsMu    sync.Mutex
	stats      = map[string]*clientCounts{}
	statsStart = now()
)

func counts(label string) *clientCounts {
	c := stats[label]
	if c == nil {
		if len(stats) >= maxClientIDs {
			label = "other"
			if c = stats[label]; c != nil {
				return c
			}
		}
		c = &clientCounts{}
		stats[label] = c
	}
	return c
}

func countRequest(v *Visitor) {
	statsMu.Lock()
	defer statsMu.Unlock()
	c := counts(v.label())
	c.requests++
	c.upstream += v.upstream
	flushStats(now())
}

func countLimited(label string) {
	statsMu.Lock()
	defer statsMu.Unlock()
	counts(label).limited++
}

func flushStats(now time.Time) {
	if now.Sub(statsStart) < clientStatsEvery || len(stats) == 0 {
		return
	}
	labels := make([]string, 0, len(stats))
	for l := range stats {
		labels = append(labels, l)
	}
	slices.Sort(labels)
	parts := make([]string, len(labels))
	for i, l := range labels {
		c := stats[l]
		parts[i] = fmt.Sprintf("%s=%d (upstream %d, limited %d)", l, c.requests, c.upstream, c.limited)
	}
	log.Printf("api clients, last %s: %s", now.Sub(statsStart).Round(time.Second), strings.Join(parts, ", "))
	stats = map[string]*clientCounts{}
	statsStart = now
}
