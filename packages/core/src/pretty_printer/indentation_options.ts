export interface IIndentationOptions {
  alignTryCatch?: boolean;
  selectionScreenBlockIndentation?: boolean,
  globalClassSkipFirst?: boolean;
  /** comments, INCLUDE TYPE and the second statement of a line get an indentation too, not -1 */
  strict?: boolean;
}
