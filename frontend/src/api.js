const BASE = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8000";

export class ApiError extends Error {
  constructor(message, status, errors = [], code = null) {
    super(message);
    this.status = status; // 0 means the server could not be reached
    this.errors = errors; // [{field, message, code}]
    this.code = code; // stable name such as "photo_type"; the UI translates it
  }
}

function parseError(status, text) {
  try {
    const d = JSON.parse(text).detail;
    if (d && typeof d === "object") return new ApiError(d.message, status, d.errors ?? [], d.code ?? d.errors?.[0]?.code ?? null);
  } catch {
    /* not JSON */
  }
  return new ApiError(status ? `Server error (${status}).` : "Cannot reach the server.", status);
}

async function request(path, method = "GET", body) {
  let res;
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      ...(body !== undefined ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}),
    });
  } catch {
    throw parseError(0, "");
  }
  const text = await res.text();
  if (!res.ok) throw parseError(res.status, text);
  return res.status === 204 || text === "" ? null : JSON.parse(text); // 204 No Content has no body
}

// Turns "/media/x.jpg" into a full URL; S3 links are already absolute.
export function assetUrl(url) {
  if (!url) return null;
  return url.startsWith("http") ? url : `${BASE}${url}`;
}

export const listPlots = () => request("/api/plots");
export const getPlot = (id) => request(`/api/plots/${id}`);
export const getPhotos = (id) => request(`/api/plots/${id}/photos`);
// Deletes the plot with its photos, sensor readings, analyses and recommendations.
export const deletePlot = (id) => request(`/api/plots/${id}`, "DELETE");
// Also deletes the soil analysis, crop suitability and recommendation that were made from this photo.
export const deletePhoto = (plotId, photoId) => request(`/api/plots/${plotId}/photos/${photoId}`, "DELETE");
// Newest first. A plot with no readings gives an empty list, not an error.
export const getReadings = (id, limit = 200) => request(`/api/plots/${id}/readings?limit=${limit}`);

// No IoT hardware yet: asks the server to bring the plot's simulated sensor values up to date (the first call
// fills the last 48 hours). With SENSOR_SIMULATION=off it adds nothing. Always safe to call.
export const simulateReadings = (id) => request(`/api/plots/${id}/readings/simulate`, "POST");

// XMLHttpRequest, because fetch cannot report upload progress.
function upload(path, fields, photo, onProgress) {
  return new Promise((resolve, reject) => {
    const form = new FormData();
    Object.entries(fields).forEach(([k, v]) => {
      if (v !== "" && v != null) form.append(k, v);
    });
    if (photo) form.append("photo", photo);

    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${BASE}${path}`);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && onProgress) onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve(JSON.parse(xhr.responseText));
      else reject(parseError(xhr.status, xhr.responseText));
    };
    xhr.onerror = () => reject(parseError(0, ""));
    xhr.send(form);
  });
}

export const createPlot = (fields, photo, onProgress) => upload("/api/plots", fields, photo, onProgress);
export const addPhoto = (plotId, photo, onProgress) => upload(`/api/plots/${plotId}/photos`, {}, photo, onProgress);

// Increment 3: soil photo analysis and crop suitability. Increment 4: recommendation.
export const runSoilAnalysis = (plotId) => request(`/api/plots/${plotId}/soil-analysis`, "POST");
export const getLatestSoilAnalysis = (plotId) => request(`/api/plots/${plotId}/soil-analysis/latest`);
export const runSuitability = (plotId) => request(`/api/plots/${plotId}/suitability`, "POST");
export const getLatestSuitability = (plotId) => request(`/api/plots/${plotId}/suitability/latest`);
export const createRecommendation = (plotId, body = {}) => request(`/api/plots/${plotId}/recommendations`, "POST", body);
export const getLatestRecommendation = (plotId) => request(`/api/plots/${plotId}/recommendations/latest`);
export const updatePlot = (plotId, changes) => request(`/api/plots/${plotId}`, "PATCH", changes);
