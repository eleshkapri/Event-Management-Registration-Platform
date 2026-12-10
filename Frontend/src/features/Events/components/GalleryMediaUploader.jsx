import { useState } from "react";
import { TrashIcon, UploadCloudIcon } from "../../../components/Icons";
import { safeMediaSrc, validateImageWithSignature } from "../../../utils/security";
import { uploadMediaGallery, uploadMediaImage } from "../event.api";

const MAX_GALLERY_ITEMS = 6;

/**
 * Shared media uploader for Event Banner, Logo, Gallery images, and Promotional Video URL.
 */
export default function GalleryMediaUploader({
  bannerUrl,
  logoUrl,
  galleryImages = [],
  promoVideoUrl = "",
  videoError = "",
  onFieldChange,
  onToast,
}) {
  const [uploadingKey, setUploadingKey] = useState("");

  const handleSingleUpload = async (fieldKey, file, e) => {
    if (!file) return;
    const check = await validateImageWithSignature(file, 3);
    if (!check.valid) {
      onToast?.(check.error, "danger");
      e.target.value = "";
      return;
    }

    setUploadingKey(fieldKey);
    try {
      const res = await uploadMediaImage(file);
      onFieldChange(fieldKey, res.url);
      onToast?.(fieldKey === "bannerUrl" ? "Event banner uploaded." : "Event emblem uploaded.");
    } catch (err) {
      onToast?.(err?.response?.data?.message || "Could not upload image. Please retry.", "danger");
    } finally {
      setUploadingKey("");
      e.target.value = "";
    }
  };

  const handleGalleryUpload = async (e) => {
    const picked = Array.from(e.target.files || []);
    if (!picked.length) return;

    const remainingSlots = MAX_GALLERY_ITEMS - galleryImages.length;
    if (remainingSlots <= 0) {
      onToast?.(`Up to ${MAX_GALLERY_ITEMS} gallery images are allowed.`, "danger");
      e.target.value = "";
      return;
    }

    const batch = picked.slice(0, remainingSlots);
    for (const file of batch) {
      const check = await validateImageWithSignature(file, 3);
      if (!check.valid) {
        onToast?.(check.error, "danger");
        e.target.value = "";
        return;
      }
    }

    setUploadingKey("gallery");
    try {
      const res = await uploadMediaGallery(batch);
      const uploadedUrls = res.urls || [];
      onFieldChange("galleryImages", [...galleryImages, ...uploadedUrls].slice(0, MAX_GALLERY_ITEMS));
      onToast?.(`Uploaded ${uploadedUrls.length} gallery image${uploadedUrls.length === 1 ? "" : "s"}.`);
    } catch (err) {
      onToast?.(err?.response?.data?.message || "Gallery upload failed. Please retry.", "danger");
    } finally {
      setUploadingKey("");
      e.target.value = "";
    }
  };

  return (
    <>
      <div className="field-group span-2">
        <div className="field-label-row">
          <span className="field-label">Event Banner Image</span>
          {bannerUrl && bannerUrl !== "/images/hero-auditorium.jpg" && (
            <button
              type="button"
              className="btn btn--ghost btn--xs"
              onClick={() => onFieldChange("bannerUrl", "/images/hero-auditorium.jpg")}
            >
              Use Default Banner
            </button>
          )}
        </div>
        <label className="dropzone-box">
          <img
            src={safeMediaSrc(bannerUrl, "/images/hero-auditorium.jpg")}
            alt="Banner preview"
            className="dropzone-box__preview"
          />
          <span className="dropzone-box__label">
            <UploadCloudIcon style={{ width: 16, height: 16, verticalAlign: "middle" }} />{" "}
            {uploadingKey === "bannerUrl"
              ? "Uploading banner to server..."
              : "Upload custom banner (PNG, JPG, WebP up to 3MB)"}
          </span>
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            disabled={Boolean(uploadingKey)}
            hidden
            onChange={(e) => handleSingleUpload("bannerUrl", e.target.files?.[0], e)}
          />
        </label>
      </div>

      <div className="field-group">
        <div className="field-label-row">
          <span className="field-label">Event Logo</span>
          {logoUrl && (
            <button
              type="button"
              className="btn btn--ghost btn--xs"
              onClick={() => onFieldChange("logoUrl", "")}
            >
              Remove Logo
            </button>
          )}
        </div>
        <label className="dropzone-box">
          {logoUrl ? (
            <img src={safeMediaSrc(logoUrl, "")} alt="Event logo" className="dropzone-box__avatar" />
          ) : (
            <UploadCloudIcon />
          )}
          <span className="dropzone-box__label">
            {uploadingKey === "logoUrl" ? "Uploading emblem..." : "Upload event emblem (PNG, JPG, WebP)"}
          </span>
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            disabled={Boolean(uploadingKey)}
            hidden
            onChange={(e) => handleSingleUpload("logoUrl", e.target.files?.[0], e)}
          />
        </label>
      </div>

      <div className="field-group">
        <label htmlFor="ev-video">Promotional Video Link</label>
        <input
          id="ev-video"
          className={`input ${videoError ? "is-invalid" : ""}`}
          placeholder="https://youtube.com/watch?v=..."
          value={promoVideoUrl}
          onChange={(e) => onFieldChange("promoVideoUrl", e.target.value)}
        />
        {videoError ? (
          <span className="field-error">{videoError}</span>
        ) : (
          <span className="field-hint">Optional teaser video URL (http/https) featured on your event page.</span>
        )}
      </div>

      <div className="field-group span-2">
        <div className="field-label-row">
          <span className="field-label">
            Event Gallery Images <span className="badge-soft-tag">Bonus &bull; up to {MAX_GALLERY_ITEMS}</span>
          </span>
          <span className="field-hint">{galleryImages.length} / {MAX_GALLERY_ITEMS} uploaded</span>
        </div>

        <div className="gallery-upload-grid">
          {galleryImages.map((imgUrl, idx) => (
            <div key={`${imgUrl}-${idx}`} className="gallery-thumb-card">
              <img src={safeMediaSrc(imgUrl, "/images/hero-auditorium.jpg")} alt={`Event gallery ${idx + 1}`} />
              <button
                type="button"
                className="gallery-thumb-card__remove"
                aria-label={`Remove gallery image ${idx + 1}`}
                onClick={() =>
                  onFieldChange(
                    "galleryImages",
                    galleryImages.filter((_, i) => i !== idx)
                  )
                }
              >
                <TrashIcon size={13} />
              </button>
            </div>
          ))}

          {galleryImages.length < MAX_GALLERY_ITEMS && (
            <label className="dropzone-box gallery-add-tile">
              <UploadCloudIcon />
              <span>
                {uploadingKey === "gallery" ? "Uploading..." : "+ Add Photos"}
              </span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                multiple
                disabled={Boolean(uploadingKey)}
                hidden
                onChange={handleGalleryUpload}
              />
            </label>
          )}
        </div>
      </div>
    </>
  );
}
