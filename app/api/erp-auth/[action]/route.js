import { erpRuntime } from "@/lib/erp/auth/runtime.mjs";

async function handle(request, { params }) {
  try {
    return await erpRuntime().handle(request, (await params).action);
  } catch {
    return Response.json({ error: "Layanan login ERP belum dikonfigurasi." },
      { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
export { handle as GET, handle as POST };
