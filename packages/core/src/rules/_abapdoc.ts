import {Comment} from "../abap/2_statements/statements/_statement";
import {AbstractToken} from "../abap/1_lexer/tokens/abstract_token";
import {StatementNode} from "../abap/nodes";

export interface IShorttext {
  /** the attributes of the <p> tag */
  attributes: string;
  synchronized: boolean;
  /** the content, blanks and line breaks as one blank, trimmed, entities not decoded */
  text: string;
  /** the "! line the shorttext starts in */
  token: AbstractToken;
}

/** the "! lines directly in front of the statement at the index, on consecutive rows */
export function abapDocBefore(statements: readonly StatementNode[], index: number): AbstractToken[] {
  const block: AbstractToken[] = [];
  let row = statements[index].getStart().getRow();
  for (let i = index - 1; i >= 0; i--) {
    const token = statements[i].getFirstToken();
    if (!(statements[i].get() instanceof Comment) || token.getStr().startsWith(`"!`) === false
        || token.getStart().getRow() !== row - 1) {
      break;
    }
    block.unshift(token);
    row = token.getStart().getRow();
  }
  return block;
}

/** the shorttexts, <p class="shorttext"> and <p class="shorttext synchronized">, of a block of "! lines */
export function shorttexts(block: readonly AbstractToken[]): IShorttext[] {
  const ret: IShorttext[] = [];
  const text = block.map(t => t.getStr().substring(2)).join("\n");
  const regex = /<p\s([^>]*class\s*=\s*"shorttext(\s+synchronized)?"[^>]*)>([\s\S]*?)<\/p>/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    ret.push({
      attributes: match[1],
      synchronized: match[2] !== undefined,
      text: match[3].replace(/\s+/g, " ").trim(),
      token: block[text.substring(0, match.index).split("\n").length - 1],
    });
  }
  return ret;
}
