export async function parseBody(req: Request): Promise<Record<string, any>> {
  const ct = req.headers.get("content-type") ?? "";
  if (ct.includes("application/json")) {
    return (await req.json()) as Record<string, any>;
  }
  if (ct.includes("application/x-www-form-urlencoded")) {
    const form = await req.formData();
    const out: Record<string, any> = {};
    for (const entry of Array.from(form.entries())) {
      out[entry[0]] = entry[1];
    }
    return out;
  }
  return {};
}
