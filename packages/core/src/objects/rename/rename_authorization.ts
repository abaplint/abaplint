import {WorkspaceEdit, TextDocumentEdit, CreateFile, RenameFile, DeleteFile, Range, TextEdit} from "vscode-languageserver-types";
import {IRegistry} from "../../_iregistry";
import {AuthorizationObject} from "../authorization_object";
import {AuthorizationCheckField} from "../authorization_check_field";
import {ABAPObject} from "../_abap_object";
import {ObjectRenamer} from "./_object_renamer";
import {RenamerHelper} from "./renamer_helper";
import {IObject} from "../_iobject";
import * as Statements from "../../abap/2_statements/statements";
import * as Expressions from "../../abap/2_statements/expressions";
import {ExpressionNode, TokenNode} from "../../abap/nodes";

/** AUTHORITY-CHECK OBJECT 'name' ID 'name' FIELD ... names the object and its fields in
 *  literals. Only a literal that is exactly the old name is renamed, in the operand after
 *  the given keyword */
function authorityCheckEdits(reg: IRegistry, keyword: "OBJECT" | "ID", oldName: string, newName: string): TextDocumentEdit[] {
  const changes: TextDocumentEdit[] = [];
  const upper = oldName.toUpperCase();
  for (const obj of reg.getObjects()) {
    if (reg.isDependency(obj) || !(obj instanceof ABAPObject)) {
      continue;
    }
    for (const file of obj.getABAPFiles()) {
      for (const statement of file.getStatements()) {
        if (!(statement.get() instanceof Statements.AuthorityCheck)) {
          continue;
        }
        const children = statement.getChildren();
        for (let i = 1; i < children.length; i++) {
          const before = children[i - 1];
          const source = children[i];
          if (!(before instanceof TokenNode)
              || before.getFirstToken().getStr().toUpperCase() !== keyword
              || !(source instanceof ExpressionNode)
              || !(source.get() instanceof Expressions.Source)) {
            continue;
          }
          const token = source.getFirstToken();
          const str = token.getStr();
          if (source.getAllTokens().length !== 1
              || (str.startsWith("'") === false && str.startsWith("`") === false)
              || str.substring(1, str.length - 1).toUpperCase() !== upper) {
            continue;
          }
          const start = token.getStart();
          const range = Range.create(start.getRow() - 1, start.getCol(), start.getRow() - 1, start.getCol() + oldName.length);
          changes.push(TextDocumentEdit.create({uri: file.getFilename(), version: 1}, [TextEdit.replace(range, newName.toUpperCase())]));
        }
      }
    }
  }
  return changes;
}

/** Authorization object (SUSO), with the AUTHORITY-CHECK OBJECT literals that name it */
export class RenameAuthorizationObject implements ObjectRenamer {
  private readonly reg: IRegistry;

  public constructor(reg: IRegistry) {
    this.reg = reg;
  }

  public buildEdits(obj: IObject, oldName: string, newName: string): WorkspaceEdit | undefined {
    if (!(obj instanceof AuthorizationObject)) {
      throw new Error("not an authorization object");
    }

    let changes: (TextDocumentEdit | CreateFile | RenameFile | DeleteFile)[] = [];
    const helper = new RenamerHelper(this.reg);
    // TOBJ-OBJCT, TOBJT-OBJECT, TOBJVORFLG-OBJCT and TACTZ-BROBJ
    for (const tag of ["OBJCT", "OBJECT", "BROBJ"]) {
      changes = changes.concat(helper.buildXMLFileEdits(obj, tag, oldName, newName));
    }
    changes = changes.concat(helper.renameFiles(obj, oldName, newName));
    changes = changes.concat(authorityCheckEdits(this.reg, "OBJECT", oldName, newName));

    return {
      documentChanges: changes,
    };
  }

}

/** Authorization field (AUTH), with the authorization objects that list it and the
 *  AUTHORITY-CHECK ... ID literals that name it */
export class RenameAuthorizationCheckField implements ObjectRenamer {
  private readonly reg: IRegistry;

  public constructor(reg: IRegistry) {
    this.reg = reg;
  }

  public buildEdits(obj: IObject, oldName: string, newName: string): WorkspaceEdit | undefined {
    if (!(obj instanceof AuthorizationCheckField)) {
      throw new Error("not an authorization field");
    }

    let changes: (TextDocumentEdit | CreateFile | RenameFile | DeleteFile)[] = [];
    const helper = new RenamerHelper(this.reg);
    changes = changes.concat(helper.buildXMLFileEdits(obj, "FIELDNAME", oldName, newName));
    changes = changes.concat(helper.renameFiles(obj, oldName, newName));

    for (const suso of this.reg.getObjectsByType("SUSO")) {
      if (this.reg.isDependency(suso)) {
        continue;
      }
      for (let i = 1; i <= 10; i++) {
        changes = changes.concat(helper.buildXMLFileEdits(suso as AuthorizationObject, "FIEL" + i, oldName, newName));
      }
    }
    changes = changes.concat(authorityCheckEdits(this.reg, "ID", oldName, newName));

    return {
      documentChanges: changes,
    };
  }

}
