// Проверяем наличие видимого содержимого, не меняя текст. В частности, ZWJ и
// селекторы варианта нужны внутри составных эмодзи, но сами сообщения не образуют.
export function hasVisibleText(value: string): boolean {
  return /[^\s\p{Cc}\p{Cf}\p{Default_Ignorable_Code_Point}]/u.test(value);
}
