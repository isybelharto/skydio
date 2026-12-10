import { createHash, createHmac, randomUUID } from "node:crypto";
import { AuthServiceError } from "./auth/supabase.mjs";

const encode = value => encodeURIComponent(value).replace(/[!'()*]/g, char =>
  "%" + char.charCodeAt(0).toString(16).toUpperCase());
const sha256 = value => createHash("sha256").update(value).digest("hex");
const hmac = (key, value) => createHmac("sha256", key).update(value).digest();
const failure = (status, message) => new AuthServiceError(status, message);

export function createCloudekaStorage({
  endpoint = "https://kencana.basic.box.cloudeka.id",
  region = "kencana",
  bucket = "blazt-pit0nm",
  accessKey,
  secretKey,
  fetchImpl = fetch,
  now = () => new Date()
} = {}) {
  function signedUrl(method, key, { headers = {}, ttl = 120, query = {} } = {}) {
    if (!accessKey || !secretKey) throw failure(503, "Koneksi Cloudeka belum dikonfigurasi.");
    const base = new URL(endpoint);
    if (base.protocol !== "https:" || base.href !== base.origin + "/" ||
        !/^[a-z0-9-]+$/.test(region) || !/^[a-z0-9.-]+$/.test(bucket) ||
        !(/^erp(?:\/[\w-]{1,180}){2,5}$/.test(key) ||
          /^project-studio\/[0-9a-f-]{36}\/projects\/[a-zA-Z0-9_-]{1,180}\/asset-[0-9a-f-]{36}$/i.test(key))) {
      throw failure(503, "Konfigurasi Cloudeka tidak valid.");
    }
    const time = now().toISOString().replace(/[:-]|\.\d{3}/g, "");
    const day = time.slice(0, 8);
    const scope = day + "/" + region + "/s3/aws4_request";
    const path = "/" + [bucket, ...key.split("/")].map(encode).join("/");
    const names = Object.keys({ ...headers, host: base.host }).sort();
    const canonicalHeaders = names.map(name => name + ":" + (name === "host" ? base.host : headers[name]) + "\n").join("");
    const parameters = {
      ...query,
      "X-Amz-Algorithm": "AWS4-HMAC-SHA256",
      "X-Amz-Credential": accessKey + "/" + scope,
      "X-Amz-Date": time,
      "X-Amz-Expires": String(ttl),
      "X-Amz-SignedHeaders": names.join(";")
    };
    const canonicalQuery = Object.keys(parameters).sort().map(name => encode(name) + "=" + encode(parameters[name])).join("&");
    const canonical = [method, path, canonicalQuery, canonicalHeaders, names.join(";"), "UNSIGNED-PAYLOAD"].join("\n");
    const signingKey = ["AWS4" + secretKey, day, region, "s3", "aws4_request"].reduce(hmac);
    const signature = hmac(signingKey, ["AWS4-HMAC-SHA256", time, scope, sha256(canonical)].join("\n")).toString("hex");
    return base.origin + path + "?" + canonicalQuery + "&X-Amz-Signature=" + signature;
  }

  async function request(method, key, headers = {}, body) {
    const url = signedUrl(method, key, { headers });
    try {
      return await fetchImpl(url, { method, headers, body, redirect: "error", signal: AbortSignal.timeout(30_000) });
    } catch {
      throw failure(503, "Cloudeka tidak dapat dijangkau.");
    }
  }

  async function head(key) {
    const result = await request("HEAD", key);
    if (result.status === 404) return null;
    if (!result.ok) throw failure(503, "File tidak dapat diperiksa di Cloudeka.");
    return {
      size: Number(result.headers.get("content-length")),
      type: result.headers.get("content-type")?.split(";")[0].trim().toLowerCase(),
      digest: result.headers.get("x-amz-meta-erp-sha256"),
      etag: result.headers.get("etag")
    };
  }

  function prepareUpload(key, size, type) {
    const headers = { "content-type": type };
    const signatureHeaders = { ...headers, "content-length": String(size) };
    return { url: signedUrl("PUT", stagingKey(key), { headers: signatureHeaders, ttl: 900 }), headers };
  }
  const stagingKey = key => "erp/incoming/" + key.slice(4);

  async function discard(key) {
    const response=await request("DELETE",key);
    if(!response.ok&&response.status!==404)throw failure(503,"Cloudeka belum dapat membersihkan unggahan sementara.");
  }

  async function publishUpload(key, size, type, uploadKey = key) {
    const source=stagingKey(uploadKey);
    const before=await head(source);
    if(before?.size!==size||before.type!==type||!before.etag)throw failure(409,"File belum lengkap atau tidak sesuai dengan data unggahan.");
    const destination=key+"/"+randomUUID();
    const headers={
      "x-amz-copy-source":"/"+[bucket,...source.split("/")].map(encode).join("/"),
      "x-amz-copy-source-if-match":before.etag
    };
    try {
      const response=await request("PUT",destination,headers);
      if (response.status===412)throw failure(409,"Isi unggahan berubah. Coba lagi.");
      const xml=await response.text();
      if(!response.ok||!/<(?:\w+:)?CopyObjectResult(?:\s|>)/.test(xml) || /<(?:\w+:)?Error(?:\s|>)/.test(xml))
        throw failure(503,"Salinan file belum terkonfirmasi.");
    } catch(error) {
      if(error.status!==503)throw error;
      const copied=await head(destination).catch(()=>null);
      if(copied?.size!==size||copied.type!==type||copied.etag!==before.etag)throw error;
    }
    const after=await head(destination);
    if(after?.size!==size||after.type!==type||after.etag!==before.etag){
      await discard(destination).catch(()=>{});
      throw failure(409,"Salinan file tidak sesuai. Coba lagi.");
    }
    return destination;
  }

  async function put(baseKey, body) {
    const digest = sha256(body);
    const key=baseKey+"/"+digest;
    const headers = { "content-type": "application/octet-stream", "content-length": String(body.byteLength),
      "x-amz-meta-erp-sha256": digest };
    let response;
    try {
      response = await request("PUT", key, headers, body);
    } catch (error) {
      if (error.status===503 && (await head(key).catch(()=>null))?.digest===digest) return key;
      throw error;
    }
    if (response.ok) return key;
    if ([409, 412].includes(response.status) && (await head(key))?.digest === digest) return key;
    throw failure([409, 412].includes(response.status) ? 409 : 503, "File tidak dapat disimpan di Cloudeka.");
  }

  function prepareStudioUpload(key,size,type) {
    if(!Number.isSafeInteger(size)||size<1||size>1_000_000_000||typeof type!=="string"||
      type.length>100||! /^[\w.+-]+\/[\w.+-]+$/.test(type))
      throw failure(400,"Ukuran atau jenis file tidak valid.");
    const headers={"content-type":type,"content-length":String(size)};
    return {url:signedUrl("PUT",key,{headers,ttl:900}),headers:{"Content-Type":type}};
  }

  async function verifyStudioUpload(key,size,type) {
    const uploaded=await head(key);
    if(!uploaded)throw failure(409,"Berkas belum ditemukan di penyimpanan.");
    if(uploaded.size!==size||uploaded.type!==type.toLowerCase())
      throw failure(409,"Ukuran atau jenis berkas tidak cocok dengan unggahan.");
  }

  function downloadUrl(key, name) {
    const attachment = "attachment; filename*=UTF-8''" + encode(name);
    return signedUrl("GET", key, { query: { "response-content-disposition": attachment,
      "response-content-type": "application/octet-stream" } });
  }
  function previewUrl(key, type) {
    if (!["application/pdf","video/mp4","video/webm","video/quicktime","image/jpeg","image/png","image/webp","audio/mpeg","audio/mp3","audio/wav","audio/x-wav","audio/aac","audio/ogg","audio/mp4","audio/flac","audio/x-flac"].includes(type))
      throw failure(415, "Pratinjau belum tersedia untuk jenis file ini.");
    return signedUrl("GET", key, { ttl: 900, query: { "response-content-disposition": "inline",
      "response-content-type": type } });
  }
  return { head, prepareUpload, prepareStudioUpload, verifyStudioUpload, publishUpload, put, discard, discardUpload:key=>discard(stagingKey(key)), downloadUrl, previewUrl };
}

export const erpFileStorage = () => createCloudekaStorage({
  endpoint: process.env.ERP_CLOUDEKA_ENDPOINT,
  region: process.env.ERP_CLOUDEKA_REGION,
  bucket: process.env.ERP_CLOUDEKA_BUCKET,
  accessKey: process.env.ERP_CLOUDEKA_ACCESS_KEY,
  secretKey: process.env.ERP_CLOUDEKA_SECRET_KEY
});
