package server

import "testing"

func TestCheckPath(t *testing.T) {
	tests := []struct {
		segs []string
		want string
		ok   bool
	}{
		{[]string{"bill", "119", "hr", "1"}, "bill/119/hr/1", true},
		{[]string{"secrets", "1"}, "", false},
		{[]string{"bill", "..", "member"}, "", false},
	}
	for _, tt := range tests {
		got, err := CheckPath(tt.segs)
		if (err == nil) != tt.ok || got != tt.want {
			t.Errorf("CheckPath(%q) = %q, %v; want %q, ok=%v", tt.segs, got, err, tt.want, tt.ok)
		}
	}
}
