/** Whether `event` lands in a field taking text, where a view's one-key shortcuts stand aside. */
export function isTypingIn(event: KeyboardEvent): boolean {
  const target = event.target;
  return target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || (target instanceof HTMLElement && target.isContentEditable);
}
