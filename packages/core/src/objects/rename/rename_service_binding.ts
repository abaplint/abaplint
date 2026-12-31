import {WorkspaceEdit, TextDocumentEdit, CreateFile, RenameFile, DeleteFile} from "vscode-languageserver-types";
import {IRegistry} from "../../_iregistry";
import {ServiceBinding} from "../service_binding";
import {ObjectRenamer} from "./_object_renamer";
import {RenamerHelper} from "./renamer_helper";
import {IObject} from "../_iobject";
import {RenameServiceDefinition} from "./rename_service_definition";

/** service binding. An OData V4 binding comes with a service group (G4BA) of its name, it is renamed with it */
export class RenameServiceBinding implements ObjectRenamer {
  private readonly reg: IRegistry;

  public constructor(reg: IRegistry) {
    this.reg = reg;
  }

  public buildEdits(obj: IObject, oldName: string, newName: string): WorkspaceEdit | undefined {
    if (!(obj instanceof ServiceBinding)) {
      throw new Error("RenameServiceBinding, not a service binding");
    }

    let changes: (TextDocumentEdit | CreateFile | RenameFile | DeleteFile)[] = [];
    const helper = new RenamerHelper(this.reg);
    // NAME of the metadata and of the binding implementation; the published service has the name of
    // the binding by default, a service named otherwise stays
    changes = changes.concat(helper.buildXMLFileEdits(obj, "NAME", oldName, newName));
    changes = changes.concat(helper.buildXMLFileEdits(obj, "SERVICE_NAME", oldName, newName));
    changes = changes.concat(helper.renameFiles(obj, oldName, newName));

    const group = this.reg.getObject("G4BA", oldName);
    if (group !== undefined && this.reg.isDependency(group) === false) {
      for (const file of group.getFiles()) {
        changes = changes.concat(RenameServiceDefinition.renameWholeName(file, oldName, newName));
      }
      changes = changes.concat(helper.renameFiles(group, oldName, newName));
    }

    return {
      documentChanges: changes,
    };
  }

}
