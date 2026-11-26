type ClassValue = string | false | null | undefined;

/** Joins conditional class names. Keeps `clsx` out of the dependency list. */
export function cx(...values: ClassValue[]): string {
  let result = '';
  for (const value of values) {
    if (!value) continue;
    result = result.length === 0 ? value : `${result} ${value}`;
  }
  return result;
}
