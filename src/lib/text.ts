/** Lowercase, without accents: "Conceição" -> "conceicao". Compares names the way people type them. */
export const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

/** "Maria da Conceição" -> "maria-da-conceicao": lowercase letters and digits joined by hyphens. */
export const slugify = (text: string) =>
  fold(text)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
