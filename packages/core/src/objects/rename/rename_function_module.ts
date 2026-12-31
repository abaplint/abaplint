import {WorkspaceEdit, TextDocumentEdit, CreateFile, RenameFile, DeleteFile, Range, TextEdit} from "vscode-languageserver-types";
import * as Statements from "../../abap/2_statements/statements";
import * as Expressions from "../../abap/2_statements/expressions";
import {IRegistry} from "../../_iregistry";
import {FunctionGroup} from "../function_group";
import {ABAPObject} from "../_abap_object";
import {ObjectRenamer} from "./_object_renamer";
import {RenamerHelper} from "./renamer_helper";
import {IObject} from "../_iobject";
import {LSPUtils} from "../../lsp/_lsp_utils";

/** Function module, a part of its function group: FUNCNAME in the XML of the group, the file of the
 *  module, FUNCTION in it and every CALL FUNCTION that names the module in a literal. A name in a
 *  variable is not followed, see the literals setting */
export class RenameFunctionModule implements ObjectRenamer {
  private readonly reg: IRegistry;

  public constructor(reg: IRegistry) {
    this.reg = reg;
  }

  /** the object is the function group holding the module */
  public buildEdits(obj: IObject, oldName: string, newName: string): WorkspaceEdit | undefined {
    if (!(obj instanceof FunctionGroup)) {
      throw new Error("RenameFunctionModule, not a function group");
    }
    const module = obj.getModule(oldName);
    if (module === undefined) {
      throw new Error("RenameFunctionModule, module " + oldName + " not found");
    }
    const file = obj.getModuleFile(module);

    let changes: (TextDocumentEdit | CreateFile | RenameFile | DeleteFile)[] = [];
    const helper = new RenamerHelper(this.reg);
    changes = changes.concat(helper.buildXMLFileEdits(obj, "FUNCNAME", oldName, newName));

    if (file !== undefined) {
      for (const s of file.getStatements()) {
        if (s.get() instanceof Statements.FunctionModule) {
          const field = s.findDirectExpression(Expressions.Field);
          if (field) {
            changes.push(TextDocumentEdit.create({uri: file.getFilename(), version: 1},
                                                 [TextEdit.replace(LSPUtils.tokenToRange(field.getFirstToken()), newName.toLowerCase())]));
          }
        }
      }
    }
    changes = changes.concat(this.callEdits(oldName, newName));

    if (file !== undefined) {
      const oldFile = "." + oldName.toLowerCase().replace(/\//g, "#") + ".abap";
      const newFile = "." + newName.toLowerCase().replace(/\//g, "#") + ".abap";
      const filename = file.getFilename();
      if (filename.toLowerCase().endsWith(oldFile)) {
        changes.push(RenameFile.create(filename, filename.substring(0, filename.length - oldFile.length) + newFile));
      }
    }

    return {
      documentChanges: changes,
    };
  }

  /** CALL FUNCTION 'NAME', the literal keeps its quote and is upper case unless it was lower case */
  private callEdits(oldName: string, newName: string): TextDocumentEdit[] {
    const changes: TextDocumentEdit[] = [];
    const upper = oldName.toUpperCase();
    for (const o of this.reg.getObjects()) {
      if (!(o instanceof ABAPObject) || this.reg.isDependency(o)) {
        continue;
      }
      for (const file of o.getABAPFiles()) {
        const edits: TextEdit[] = [];
        for (const s of file.getStatements()) {
          if (!(s.get() instanceof Statements.CallFunction)) {
            continue;
          }
          const name = s.findDirectExpression(Expressions.FunctionName)?.findDirectExpression(Expressions.Constant);
          if (name === undefined || name.getAllTokens().length !== 1) {
            continue;
          }
          const token = name.getFirstToken();
          const str = token.getStr();
          const inner = str.substring(1, str.length - 1);
          if ((str.startsWith("'") === false && str.startsWith("`") === false) || inner.toUpperCase() !== upper) {
            continue;
          }
          const value = inner === inner.toLowerCase() && inner !== inner.toUpperCase() ? newName.toLowerCase() : newName.toUpperCase();
          const start = token.getStart();
          const range = Range.create(start.getRow() - 1, start.getCol(), start.getRow() - 1, start.getCol() + inner.length);
          edits.push(TextEdit.replace(range, value));
        }
        if (edits.length > 0) {
          changes.push(TextDocumentEdit.create({uri: file.getFilename(), version: 1}, edits));
        }
      }
    }
    return changes;
  }

}
