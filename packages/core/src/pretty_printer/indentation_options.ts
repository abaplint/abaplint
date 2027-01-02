export interface IIndentationOptions {
  alignTryCatch?: boolean;
  selectionScreenBlockIndentation?: boolean,
  globalClassSkipFirst?: boolean;
  /** a comment starting with a quotation mark, on a line of its own, gets the indentation of the block it is in, not -1 */
  indentComments?: boolean;
  /** one step for all blocks and none for branches and sections, so WHEN has the indentation of CASE, and PUBLIC SECTION the one
   * of CLASS. Comments, INCLUDE TYPE and the second statement of a line get an indentation too, not -1 */
  strict?: boolean;
}
