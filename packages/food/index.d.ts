export function foodKey(name: string): string;
export const foods: Record<string, string>;
export function ingredient(name: string): string;
export function burmeseName(name: string): string;
export function asciiDigits(text: string): string;
export function measureUnit(unit: string): string;
export function grams(quantity: number, unit: string): number | undefined;
export const dishes: {
  id: string;
  title: string;
  myTitle: string;
  ingredients: string[];
  steps: string[];
  mySteps: string[];
  tags: string[];
  timeMinutes: number;
  quantity: number;
  unit: string;
}[];
