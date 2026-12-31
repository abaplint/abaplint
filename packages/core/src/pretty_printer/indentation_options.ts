export interface IIndentationOptions {
  alignTryCatch?: boolean;
  selectionScreenBlockIndentation?: boolean,
  globalClassSkipFirst?: boolean;
  /** one step for all blocks and none for branches and sections, so WHEN has the indentation of CASE, and PUBLIC SECTION the one
   * of CLASS. Comments, INCLUDE TYPE and the second statement of a line get an indentation too, not -1 */
  strict?: boolean;
}
