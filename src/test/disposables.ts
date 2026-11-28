/**
 * What a test created and the setup must dispose after it. Kept free of any auth-js import,
 * so a test file can still `vi.mock` that package: setup files load before test files.
 */
interface Disposable {
  dispose(): Promise<void>;
}

const pending = new Set<Disposable>();

export function disposeAfterTest(item: Disposable): void {
  pending.add(item);
}

export async function disposeTestResources(): Promise<void> {
  const items = [...pending];
  pending.clear();
  await Promise.all(items.map((item) => item.dispose()));
}
