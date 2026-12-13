/** Every limit counts Unicode code points, the same way on the device and the server. */
export function countCharacters(text: string): number {
  return [...text].length;
}
