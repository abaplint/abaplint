import {IRegistry} from "../../_iregistry";
import {WorkspaceEdit, TextDocumentEdit, CreateFile, RenameFile, DeleteFile} from "vscode-languageserver-types";
import {Table} from "..";
import {ObjectRenamer} from "./_object_renamer";
import {IObject} from "../_iobject";
import {RenamerHelper} from "./renamer_helper";

export class RenameTable implements ObjectRenamer {
  private readonly reg: IRegistry;

  public constructor(reg: IRegistry) {
    this.reg = reg;
  }

  public buildEdits(obj: IObject, oldName: string, newName: string): WorkspaceEdit | undefined {
    if (!(obj instanceof Table)) {
      throw new Error("RenameTable, not a table");
    }

    let changes: (TextDocumentEdit | CreateFile | RenameFile | DeleteFile)[] = [];
    const helper = new RenamerHelper(this.reg);
    changes = changes.concat(helper.buildXMLFileEdits(obj, "TABNAME", oldName, newName));
    changes = changes.concat(helper.buildXMLFileEdits(obj, "FORTABLE", oldName, newName));
    changes = changes.concat(helper.buildXMLFileEdits(obj, "CHECKTABLE", oldName, newName));
    changes = changes.concat(helper.renameFiles(obj, oldName, newName));
    changes = changes.concat(helper.renameDDICCodeReferences(obj, oldName, newName));
    // FORTABLE in other tables is the table with the foreign key, ie. that other table, not this one
    changes = changes.concat(helper.renameDDICTABLReferences(obj, oldName, newName, ["ROLLNAME", "PRECFIELD", "CHECKTABLE"]));
    changes = changes.concat(helper.renameDDICTTYPReferences(obj, oldName, newName));
    changes = changes.concat(helper.renameDDICFUGRReferences(oldName, newName));

    return {
      documentChanges: changes,
    };
  }

}