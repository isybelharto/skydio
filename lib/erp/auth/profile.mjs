import { AuthServiceError } from "./supabase.mjs";

const avatarPrefix = "data:image/webp;base64,";
const invalid = message => new AuthServiceError(400, message);

function validAvatar(value) {
  if (typeof value !== "string" || !value.startsWith(avatarPrefix) || value.length > 32 * 1024) return false;
  const encoded = value.slice(avatarPrefix.length);
  const bytes = Buffer.from(encoded, "base64");
  return bytes.length > 12 && bytes.toString("base64") === encoded &&
    bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP";
}

export function profileAppearance(user) {
  const metadata = user?.user_metadata;
  return {
    displayName: typeof metadata?.erp_display_name === "string" ? metadata.erp_display_name.slice(0, 80).trim() : "",
    avatar: validAvatar(metadata?.pm_avatar) ? metadata.pm_avatar : ""
  };
}

export async function updateProfile(client, token, body) {
  if (body?.operation === "appearance") {
    const data = {};
    if (Object.hasOwn(body, "displayName")) {
      if (typeof body.displayName !== "string" || body.displayName.trim().length > 80) {
        throw invalid("Nama tampilan maksimal 80 karakter.");
      }
      data.erp_display_name = body.displayName.trim();
    }
    if (Object.hasOwn(body, "avatar")) {
      if (body.avatar !== null && !validAvatar(body.avatar)) throw invalid("Avatar WebP tidak valid.");
      data.pm_avatar = body.avatar;
    }
    if (!Object.keys(data).length) throw invalid("Pilih informasi profil yang ingin diubah.");
    const user = await client.request("/auth/v1/user", { method: "PUT", token, body: { data } });
    return profileAppearance(user);
  }

  if (body?.operation === "password") {
    const { currentPassword, password } = body;
    if (typeof currentPassword !== "string" || !currentPassword || currentPassword.length > 4096) {
      throw invalid("Isi kata sandi saat ini.");
    }
    if (typeof password !== "string" || password.length < 12 || Buffer.byteLength(password, "utf8") > 72) {
      throw invalid("Kata sandi baru minimal 12 karakter dan maksimal 72 byte.");
    }
    if (currentPassword === password) throw invalid("Gunakan kata sandi baru yang berbeda.");
    try {
      await client.request("/auth/v1/user", { method: "PUT", token, body: { current_password: currentPassword, password } });
    } catch (error) {
      if ([400, 401, 403, 422].includes(error.status)) {
        throw invalid("Periksa kata sandi saat ini atau masuk kembali sebelum mencoba lagi.");
      }
      throw error;
    }
    return { changed: true };
  }

  throw invalid("Pengaturan profil tidak dikenal.");
}
