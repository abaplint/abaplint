import {WorkspaceEdit, TextDocumentEdit, CreateFile, RenameFile, DeleteFile, Range, TextEdit} from "vscode-languageserver-types";
import {IRegistry} from "../../_iregistry";
import {MIMEObject} from "../mime_object";
import {ObjectRenamer} from "./_object_renamer";
import {IObject} from "../_iobject";
import {ABAPObject} from "../_abap_object";
import {StringToken, StringTemplate, StringTemplateBegin, StringTemplateMiddle, StringTemplateEnd} from "../../abap/1_lexer/tokens";

/** MIME object (SMIM). Its object name is a GUID and stays, what is renamed is its file name, newName is the
 *  new file name: the last part of its URL, /SAP/PUBLIC/ZFOO/zfoo_logo.png becomes /SAP/PUBLIC/ZFOO/zbar_logo.png,
 *  its FILE_NAME and the name of its data file, <guid>.smim.zfoo_logo.png. ABAP code refers to a MIME object by
 *  its URL, a string literal or string template that holds the whole old URL gets the new one. A folder has no
 *  file name and is not renamed */
export class RenameMIMEObject implements ObjectRenamer {
  private readonly reg: IRegistry;

  public constructor(reg: IRegistry) {
    this.reg = reg;
  }

  /** the file name of a MIME object, the last part of its URL, undefined for a folder */
  public static fileName(obj: MIMEObject): string | undefined {
    const url = obj.getURL();
    if (url === undefined || obj.isFolder()) {
      return undefined;
    }
    const name = url.substring(url.lastIndexOf("/") + 1);
    return name === "" ? undefined : name;
  }

  public buildEdits(obj: IObject, _oldName: string, newName: string): WorkspaceEdit | undefined {
    if (!(obj instanceof MIMEObject)) {
      throw new Error("RenameMIMEObject, not a MIME object");
    }
    const oldFileName = RenameMIMEObject.fileName(obj);
    if (oldFileName === undefined) {
      throw new Error("RenameMIMEObject, a MIME folder has no file name");
    } else if (newName === "" || /[/\\\s]/.test(newName)) {
      throw new Error("RenameMIMEObject, not a file name: " + newName);
    }
    const oldURL = obj.getURL()!;
    const newURL = oldURL.substring(0, oldURL.length - oldFileName.length) + newName;

    const changes: (TextDocumentEdit | CreateFile | RenameFile | DeleteFile)[] = [];
    const xml = obj.getXMLFile();
    if (xml !== undefined) {
      const rows = xml.getRawRows();
      for (let i = 0; i < rows.length; i++) {
        for (const [tag, oldValue, newValue] of [["URL", oldURL, newURL], ["FILE_NAME", oldFileName, newName]]) {
          const search = "<" + tag + ">" + oldValue + "</" + tag + ">";
          const index = rows[i].indexOf(search);
          if (index >= 0) {
            const start = index + tag.length + 2;
            changes.push(TextDocumentEdit.create({uri: xml.getFilename(), version: 1},
                                                 [TextEdit.replace(Range.create(i, start, i, start + oldValue.length), newValue)]));
          }
        }
      }
    }

    const data = obj.getDataFile();
    const suffix = ".smim." + oldFileName.toLowerCase();
    if (data !== undefined && data.getFilename().toLowerCase().endsWith(suffix)) {
      const filename = data.getFilename();
      changes.push(RenameFile.create(filename, filename.substring(0, filename.length - suffix.length) + ".smim." + newName.toLowerCase()));
    }

    changes.push(...this.literalEdits(oldURL, oldFileName, newName));

    return {
      documentChanges: changes,
    };
  }

  /** the whole URL in string literals and string templates, in any case, not a longer URL that starts with it */
  private literalEdits(oldURL: string, oldFileName: string, newFileName: string): TextDocumentEdit[] {
    const changes: TextDocumentEdit[] = [];
    const escaped = oldURL.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
    const regex = new RegExp(escaped + "(?![\\w.\\-/])", "gi");
    for (const obj of this.reg.getObjects()) {
      if (!(obj instanceof ABAPObject) || this.reg.isDependency(obj)) {
        continue;
      }
      for (const file of obj.getABAPFiles()) {
        const edits: TextEdit[] = [];
        for (const token of file.getTokens()) {
          if (!(token instanceof StringToken
              || token instanceof StringTemplate
              || token instanceof StringTemplateBegin
              || token instanceof StringTemplateMiddle
              || token instanceof StringTemplateEnd)) {
            continue;
          }
          const before = token.getStr();
          // the path keeps the case it is written in, only the file name changes
          const after = before.replace(regex, found => found.substring(0, found.length - oldFileName.length) + newFileName);
          if (after !== before) {
            const row = token.getRow() - 1;
            const col = token.getCol() - 1;
            edits.push(TextEdit.replace(Range.create(row, col, row, col + before.length), after));
          }
        }
        // applied one after the other, the last token first keeps the columns of the tokens before it
        edits.reverse();
        if (edits.length > 0) {
          changes.push(TextDocumentEdit.create({uri: file.getFilename(), version: 1}, edits));
        }
      }
    }
    return changes;
  }

}
