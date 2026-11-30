/** What a test created and the setup must dispose after it. */
interface Disposable {
  dispose(): void | Promise<void>;
}

const pending = new Set<Disposable>();

export function disposeAfterTest(item: Disposable): void {
  pending.add(item);
}

export async function disposeTestResources(): Promise<void> {
  const items = [...pending];
  pending.clear();
  await Promise.all(items.map((item) => Promise.resolve(item.dispose())));
}
