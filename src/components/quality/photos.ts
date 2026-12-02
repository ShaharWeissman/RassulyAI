export async function preparePhoto(file: File) {
  if (
    !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    file.size > 15000000
  )
    throw new Error("בחר תמונת JPG, PNG או WebP עד 15 מגה.");
  const image = await createImageBitmap(file);
  try {
    const ratio = Math.min(1, 1400 / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.width * ratio));
    canvas.height = Math.max(1, Math.round(image.height * ratio));
    const context = canvas.getContext("2d")!;
    context.fillStyle = "white";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const data = canvas.toDataURL("image/jpeg", 0.65);
    if (data.length > 320000)
      throw new Error(
        "התמונה גדולה מדי לאחר דחיסה. בחר צילום ברזולוציה נמוכה יותר.",
      );
    return { id: crypto.randomUUID(), name: file.name, data };
  } finally {
    image.close();
  }
}
