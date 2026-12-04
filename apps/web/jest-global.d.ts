declare const jest: typeof import('@jest/globals').jest;
declare namespace jest {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- mirrors jest.Mock's own default
  type Mock<T extends (...args: any[]) => any = (...args: any[]) => any> = import('@jest/globals').jest.Mock<T>;
}
