import {Range, TextDocumentEdit, TextEdit, WorkspaceEdit} from "vscode-languageserver-types";
import {IRegistry} from "../../_iregistry";
import {BSPApplication} from "../bsp_application";

export interface IRenamedURL {
  oldURL: string;
  newURL: string;
}

/** Renames the URLs of renamed ICF nodes in the pages of the BSP applications, eg. a data source
 *  in a manifest.json, "/sap/bc/zfoo" -> "/sap/bc/ns/foo". A BSP refers to an ICF node by its URL,
 *  which no reference of the renamer knows. A URL is matched as a whole path, without its trailing
 *  "/" and in any case: "/sap/bc/zfoo", "/sap/bc/zfoo/" and "/sap/bc/zfoo?x=1", not "/sap/bc/zfoo_bar".
 *  The XML of the application, its attributes and the list of its pages, is not changed.
 *  abapGit stores a page as lines padded with blanks to PAGE_LINE_WIDTH characters, a padded line keeps
 *  that width: blanks at its end are removed when the new URL is longer and added when it is shorter.
 *  A line whose content does not fit into the width any more stays longer */
export class RenameURLs {
  private readonly reg: IRegistry;

  public constructor(reg: IRegistry) {
    this.reg = reg;
  }

  public buildEdits(urls: readonly IRenamedURL[]): WorkspaceEdit {
    const documentChanges: TextDocumentEdit[] = [];
    const map = new Map<string, string>();
    for (const u of urls) {
      const oldPath = withoutSlash(u.oldURL).toLowerCase();
      if (oldPath !== "") {
        map.set(oldPath, withoutSlash(u.newURL).toLowerCase());
      }
    }
    if (map.size === 0) {
      return {documentChanges};
    }
    // longest first, one pass: a replaced URL is not matched again
    const alternatives = Array.from(map.keys()).sort((a, b) => b.length - a.length).map(escape);
    const regex = new RegExp("(" + alternatives.join("|") + ")(?![A-Za-z0-9_-])", "gi");

    for (const obj of this.reg.getObjectsByType("WAPA")) {
      if (!(obj instanceof BSPApplication) || this.reg.isDependency(obj)) {
        continue;
      }
      const descriptor = obj.getXMLFile()?.getFilename();
      for (const file of obj.getFiles()) {
        if (file.getFilename() === descriptor) {
          continue;
        }
        const edits: TextEdit[] = [];
        const rows = file.getRawRows();
        for (let i = 0; i < rows.length; i++) {
          const replaced = keepWidth(rows[i], rows[i].replace(regex, found => map.get(found.toLowerCase()) ?? found));
          if (replaced !== rows[i]) {
            edits.push(TextEdit.replace(Range.create(i, 0, i, rows[i].length), replaced));
          }
        }
        if (edits.length > 0) {
          documentChanges.push(TextDocumentEdit.create({uri: file.getFilename(), version: 1}, edits));
        }
      }
    }
    return {documentChanges};
  }
}

/** the width abapGit pads the lines of a BSP page to */
const PAGE_LINE_WIDTH = 255;

function keepWidth(original: string, replaced: string): string {
  const cr = original.endsWith("\r") ? "\r" : "";
  const before = original.substring(0, original.length - cr.length);
  let after = replaced.substring(0, replaced.length - cr.length);
  if (before.length !== PAGE_LINE_WIDTH || after.length === PAGE_LINE_WIDTH) {
    return replaced;
  } else if (after.length < PAGE_LINE_WIDTH) {
    after = after.padEnd(PAGE_LINE_WIDTH, " ");
  } else {
    const content = after.trimEnd();
    after = content.length > PAGE_LINE_WIDTH ? content : content.padEnd(PAGE_LINE_WIDTH, " ");
  }
  return after + cr;
}

function withoutSlash(url: string): string {
  return url.endsWith("/") ? url.substring(0, url.length - 1) : url;
}

function escape(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
