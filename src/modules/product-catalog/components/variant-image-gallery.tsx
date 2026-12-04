"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ImagePlus, Loader2, Star, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  productCatalogService,
  type ProductVariantImageDto,
} from "../services/product-catalog-service";
import { Button } from "@/shared/components/ui/button";
import { cn } from "@/shared/lib/utils";

type Props = {
  variantId: string;
  canEdit?: boolean;
};

export function VariantImageGallery({ variantId, canEdit = true }: Props) {
  const [images, setImages] = useState<ProductVariantImageDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setImages(await productCatalogService.listVariantImages(variantId));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "بارگذاری گالری ناموفق بود.");
    } finally {
      setLoading(false);
    }
  }, [variantId]);

  useEffect(() => {
    void load();
  }, [load]);

  const onFiles = async (files: FileList | null) => {
    if (!files || files.length === 0 || !canEdit) return;
    setUploading(true);
    let ok = 0;
    for (const file of Array.from(files)) {
      try {
        await productCatalogService.uploadVariantImage(variantId, file);
        ok++;
      } catch (e) {
        toast.error(e instanceof Error ? e.message : `آپلود «${file.name}» ناموفق بود.`);
      }
    }
    if (ok > 0) toast.success(`${ok} تصویر اضافه شد.`);
    setUploading(false);
    await load();
  };

  const setPrimary = async (imageId: string) => {
    setBusyId(imageId);
    try {
      await productCatalogService.setVariantImagePrimary(imageId);
      toast.success("تصویر شاخص تنظیم شد.");
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "تنظیم تصویر شاخص ناموفق بود.");
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (imageId: string) => {
    setBusyId(imageId);
    try {
      await productCatalogService.deleteVariantImage(imageId);
      toast.success("تصویر حذف شد.");
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "حذف تصویر ناموفق بود.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="space-y-3 rounded-lg border border-border/60 bg-muted/15 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h5 className="text-xs font-semibold text-foreground">گالری تصاویر</h5>
          <p className="text-[11px] text-muted-foreground">
            چند تصویر آپلود کنید؛ یکی را به‌عنوان شاخص انتخاب کنید.
          </p>
        </div>
        {canEdit ? (
          <>
            <input
              ref={inputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              multiple
              className="hidden"
              onChange={(e) => {
                void onFiles(e.target.files);
                e.target.value = "";
              }}
            />
            <Button
              type="button"
              size="sm"
              variant="secondary"
              className="gap-1"
              disabled={uploading}
              onClick={() => inputRef.current?.click()}
            >
              {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
              افزودن تصویر
            </Button>
          </>
        ) : null}
      </div>

      {loading ? (
        <div className="flex h-24 items-center justify-center text-xs text-muted-foreground">
          <Loader2 className="me-2 h-4 w-4 animate-spin" />
          بارگذاری…
        </div>
      ) : images.length === 0 ? (
        <button
          type="button"
          disabled={!canEdit || uploading}
          onClick={() => inputRef.current?.click()}
          className={cn(
            "flex w-full flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border/80 bg-background/50 px-4 py-8 text-center text-xs text-muted-foreground transition",
            canEdit && "hover:border-primary/40 hover:bg-primary/5"
          )}
        >
          <ImagePlus className="h-6 w-6 opacity-60" />
          هنوز تصویری نیست. برای شروع اینجا کلیک کنید یا «افزودن تصویر» را بزنید.
        </button>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
          {images.map((img) => {
            const primary = !!img.is_primary;
            const busy = busyId === img.product_variant_image_id;
            return (
              <div
                key={img.product_variant_image_id}
                className={cn(
                  "group relative overflow-hidden rounded-lg border bg-background shadow-sm",
                  primary ? "border-primary ring-2 ring-primary/30" : "border-border/70"
                )}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={img.url || ""}
                  alt={img.original_name || "variant"}
                  className="aspect-square w-full object-cover"
                />
                {primary ? (
                  <span className="absolute start-2 top-2 rounded-full bg-primary px-2 py-0.5 text-[10px] font-medium text-primary-foreground">
                    شاخص
                  </span>
                ) : null}
                {canEdit ? (
                  <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-1 bg-gradient-to-t from-black/70 to-transparent px-2 py-2 opacity-100 sm:opacity-0 sm:group-hover:opacity-100">
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      className="h-7 gap-1 px-2 text-[11px]"
                      disabled={busy || primary}
                      onClick={() => void setPrimary(img.product_variant_image_id)}
                    >
                      {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Star className="h-3 w-3" />}
                      شاخص
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7 text-white hover:bg-destructive/80"
                      disabled={busy}
                      onClick={() => void remove(img.product_variant_image_id)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
