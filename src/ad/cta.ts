export function createOnce(run: () => void): () => void {
  let used = false;
  return () => {
    if (used) {
      return;
    }
    used = true;
    run();
  };
}
