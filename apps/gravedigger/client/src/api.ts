/** Reads a JSON answer, turning API errors into readable messages. */
export async function readJson<T>(response: Response): Promise<T> {
  const body = await response.json().catch(() => null);
  if (!response.ok || body === null) {
    throw new Error(body?.error?.message ?? `The server returned ${response.status}`);
  }
  return body as T;
}

export async function startDig(repo: string): Promise<string> {
  const response = await fetch('/api/runs', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ repo }),
  });
  return (await readJson<{ runId: string }>(response)).runId;
}
