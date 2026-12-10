import {WorkspaceEdit, TextDocumentEdit, CreateFile, RenameFile, DeleteFile, Range, TextEdit} from "vscode-languageserver-types";
import * as Statements from "../../abap/2_statements/statements";
import * as Expressions from "../../abap/2_statements/expressions";
import {IRegistry} from "../../_iregistry";
import {FunctionGroup} from "../function_group";
import {ABAPObject} from "../_abap_object";
import {ObjectRenamer} from "./_object_renamer";
import {IObject} from "../_iobject";
import {LSPUtils} from "../../lsp/_lsp_utils";

/** The names a function group gives its programs, for a group ZFOO or /NS/FOO:
 *  the group itself (FUNCTION-POOL zfoo), the main program SAPLZFOO and the includes
 *  LZFOO plus three characters (LZFOOTOP, LZFOOUXX, LZFOOF01, ...), the namespace in front */
class IncludeNames {
  private readonly oldName: string;
  private readonly oldNamespace: string;
  private readonly oldShort: string;
  private readonly newName: string;
  private readonly newNamespace: string;
  private readonly newShort: string;

  public constructor(oldName: string, newName: string) {
    this.oldName = oldName.toUpperCase();
    this.newName = newName.toUpperCase();
    [this.oldNamespace, this.oldShort] = IncludeNames.split(this.oldName);
    [this.newNamespace, this.newShort] = IncludeNames.split(this.newName);
  }

  /** the new name of a name of the group, in upper case, or undefined for any other name */
  public map(name: string): string | undefined {
    const upper = name.toUpperCase();
    const include = this.oldNamespace + "L" + this.oldShort;
    if (upper === this.oldName) {
      return this.newName;
    } else if (upper === this.oldNamespace + "SAPL" + this.oldShort) {
      return this.newNamespace + "SAPL" + this.newShort;
    } else if (upper.startsWith(include) && upper.length === include.length + 3) {
      return this.newNamespace + "L" + this.newShort + upper.substring(include.length);
    }
    return undefined;
  }

  private static split(name: string): [string, string] {
    const match = name.match(/^(\/\w+\/)(.*)$/);
    return match ? [match[1], match[2]] : ["", name];
  }
}

/** Function group (FUGR): the group, its main program and its includes, in the files, in the
 *  XML of the group and of its programs, and in FUNCTION-POOL, INCLUDE and PERFORM ... IN PROGRAM
 *  of every object. The function modules keep their names, they are not named after the group */
export class RenameFunctionGroup implements ObjectRenamer {
  private readonly reg: IRegistry;

  public constructor(reg: IRegistry) {
    this.reg = reg;
  }

  public buildEdits(obj: IObject, oldName: string, newName: string): WorkspaceEdit | undefined {
    if (!(obj instanceof FunctionGroup)) {
      throw new Error("RenameFunctionGroup, not a function group");
    }

    const names = new IncludeNames(oldName, newName);
    let changes: (TextDocumentEdit | CreateFile | RenameFile | DeleteFile)[] = [];
    changes = changes.concat(this.xmlEdits(obj, names));
    changes = changes.concat(this.abapEdits(names));
    changes = changes.concat(this.renameFiles(obj, oldName, newName, names));

    return {
      documentChanges: changes,
    };
  }

  /** INCLUDES-SOBJ_NAME of the group, PROGDIR-NAME of its programs and the PROGRAM of its dynpros */
  private xmlEdits(obj: FunctionGroup, names: IncludeNames): TextDocumentEdit[] {
    const changes: TextDocumentEdit[] = [];
    for (const file of obj.getFiles()) {
      if (file.getFilename().toLowerCase().endsWith(".xml") === false) {
        continue;
      }
      const edits: TextEdit[] = [];
      const rows = file.getRawRows();
      for (let row = 0; row < rows.length; row++) {
        for (const match of rows[row].matchAll(/<(SOBJ_NAME|NAME|PROGRAM)>([^<]+)<\/\1>/g)) {
          const value = match[2];
          const mapped = names.map(value);
          if (mapped === undefined) {
            continue;
          }
          const start = match.index! + match[1].length + 2;
          edits.push(TextEdit.replace(Range.create(row, start, row, start + value.length), mapped));
        }
      }
      if (edits.length > 0) {
        changes.push(TextDocumentEdit.create({uri: file.getFilename(), version: 1}, edits));
      }
    }
    return changes;
  }

  /** FUNCTION-POOL in the group, INCLUDE and PERFORM ... IN PROGRAM anywhere */
  private abapEdits(names: IncludeNames): TextDocumentEdit[] {
    const changes: TextDocumentEdit[] = [];
    for (const o of this.reg.getObjects()) {
      if (!(o instanceof ABAPObject) || this.reg.isDependency(o)) {
        continue;
      }
      for (const file of o.getABAPFiles()) {
        const edits: TextEdit[] = [];
        for (const s of file.getStatements()) {
          const type = s.get();
          if (!(type instanceof Statements.FunctionPool)
              && !(type instanceof Statements.Include)
              && !(type instanceof Statements.Perform)) {
            continue;
          }
          for (const exp of s.findAllExpressions(Expressions.IncludeName)) {
            const token = exp.getFirstToken();
            const mapped = names.map(token.getStr());
            if (mapped !== undefined) {
              edits.push(TextEdit.replace(LSPUtils.tokenToRange(token), mapped.toLowerCase()));
            }
          }
        }
        if (edits.length > 0) {
          changes.push(TextDocumentEdit.create({uri: file.getFilename(), version: 1}, edits));
        }
      }
    }
    return changes;
  }

  /** zfoo.fugr.lzfootop.abap -> zbar.fugr.lzbartop.abap, a function module file keeps its name
   *  after the group: zfoo.fugr.z_foo_get.abap -> zbar.fugr.z_foo_get.abap */
  private renameFiles(obj: FunctionGroup, oldName: string, newName: string, names: IncludeNames): RenameFile[] {
    const list: RenameFile[] = [];
    const oldFile = oldName.toLowerCase().replace(/\//g, "#");
    const newFile = newName.toLowerCase().replace(/\//g, "#");
    const modules = new Set(obj.getModules().map(m => m.getName().toLowerCase().replace(/\//g, "#")));

    for (const f of obj.getFiles()) {
      const filename = f.getFilename();
      const slash = filename.lastIndexOf("/") + 1;
      const parts = filename.substring(slash).split(".");
      if (parts.length < 3 || parts[0].toLowerCase() !== oldFile || parts[1].toLowerCase() !== "fugr") {
        continue;
      }
      parts[0] = newFile;
      if (parts.length > 3 && modules.has(parts[2].toLowerCase()) === false) {
        const mapped = names.map(parts[2].replace(/#/g, "/"));
        if (mapped !== undefined) {
          parts[2] = mapped.toLowerCase().replace(/\//g, "#");
        }
      }
      list.push(RenameFile.create(filename, filename.substring(0, slash) + parts.join(".")));
    }

    return list;
  }

}
