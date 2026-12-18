import type { Page } from "@playwright/test";

/** v5 PDP keeps the Dimensions accordion closed by default; open it the way a customer does (click the summary). */
export async function openDimensions(page: Page) {
  const acc = page.getByTestId("pdp-dimensions");
  await acc.scrollIntoViewIfNeeded();
  if (!(await acc.evaluate((el) => (el as HTMLDetailsElement).open))) await acc.locator("summary").click();
}
