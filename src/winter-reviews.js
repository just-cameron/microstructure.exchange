import { vocab } from "../review-2027/example.json";

const allowed = new Set(Object.values(vocab).flat());
const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
const error = status => Response.json({error: "Request rejected"}, {status, headers});

export async function winterReviews(request, env, path, sha256Hex) {
  const pdf = path.match(/^\/review-2027\/paper\/(\d+)\.pdf$/);
  if (pdf ? request.method !== "GET" : !["GET","PUT"].includes(request.method)) return error(405);
  const auth = request.headers.get("Authorization") || "";
  if (!/^Bearer [A-Za-z0-9_-]{43}$/.test(auth)) return error(403);
  const hash = await sha256Hex(auth.slice(7));
  const row = await env.DB.prepare(
    "SELECT profile, response, revision FROM winter2027_reviews WHERE token_hash = ?"
  ).bind(hash).first();
  if (!row) return error(403);
  const { name, papers, keywords } = JSON.parse(row.profile);
  if (pdf) {
    const id = pdf[1];
    if (!Object.hasOwn(papers,id)) return error(404);
    const obj = await env.PAPERS.get("reviews/winter2027/blind/" + id + ".pdf");
    if (!obj) return error(404);
    return new Response(obj.body, {headers: {...headers, "Content-Type":"application/pdf",
      "Content-Disposition":'attachment; filename="TME-' + id + '.pdf"'}});
  }

  let revision = row.revision;
  let state = row.response ? JSON.parse(row.response) : {answers:{},keywords,comment:"",removed:false};
  if (request.method === "PUT") {
    if (Number(request.headers.get("Content-Length")) > 20000) return error(413);
    const data = await request.json().catch(()=>null);
    if (!data) return error(400);
    if (data.revision !== revision) return error(409);
    const { answers, keywords: tags, removed, comment = "" } = data;
    if (!answers || typeof answers !== "object" || Array.isArray(answers) ||
        !Object.entries(answers).every(([k,v]) => Object.hasOwn(papers,k) && [1,2,3,4,5,"conflict"].includes(v)) ||
        !Array.isArray(tags) || tags.length > allowed.size || new Set(tags).size !== tags.length ||
        !tags.every(t=>allowed.has(t)) || typeof removed !== "boolean" ||
        typeof comment !== "string" || comment.length > 2000) return error(400);
    state = { answers, keywords: tags, removed, comment };
    const result = await env.DB.prepare(
      "UPDATE winter2027_reviews SET response=?, revision=revision+1, updated_at=datetime('now') WHERE token_hash=? AND revision=?"
    ).bind(JSON.stringify(state),hash,revision).run();
    if (result.meta.changes !== 1) return error(409);
    revision++;
  }
  const count = Object.keys(state.answers).length;
  return Response.json({name,papers,vocab,state,revision,count,
    complete: !state.removed && count === Object.keys(papers).length}, {headers});
}
