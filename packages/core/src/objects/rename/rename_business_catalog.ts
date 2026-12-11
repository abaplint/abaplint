import {WorkspaceEdit, TextDocumentEdit, CreateFile, RenameFile, DeleteFile, Range, TextEdit} from "vscode-languageserver-types";
import {IRegistry} from "../../_iregistry";
import {BusinessCatalog} from "../business_catalog";
import {BusinessCatalogAppAssignment} from "../business_catalog_app_assignment";
import {ObjectRenamer} from "./_object_renamer";
import {RenamerHelper} from "./renamer_helper";
import {IObject} from "../_iobject";

/** Business catalog (SIA1). Its app assignments (SIA7) follow: the catalog they belong to, and
 *  the catalog in the id of their tile (CHIP_ID). The assignments keep their own names, which
 *  are renamed as objects of their own */
export class RenameBusinessCatalog implements ObjectRenamer {
  private readonly reg: IRegistry;

  public constructor(reg: IRegistry) {
    this.reg = reg;
  }

  public buildEdits(obj: IObject, oldName: string, newName: string): WorkspaceEdit | undefined {
    if (!(obj instanceof BusinessCatalog)) {
      throw new Error("not a business catalog");
    }

    let changes: (TextDocumentEdit | CreateFile | RenameFile | DeleteFile)[] = [];
    const helper = new RenamerHelper(this.reg);
    for (const tag of ["BU_CATALOG_ID", "CATALOG_ID", "AGR_NAME"]) {
      changes = changes.concat(helper.buildXMLFileEdits(obj, tag, oldName, newName));
    }
    changes = changes.concat(helper.renameFiles(obj, oldName, newName));

    for (const assignment of this.reg.getObjectsByType("SIA7")) {
      const sia7 = assignment as BusinessCatalogAppAssignment;
      changes = changes.concat(helper.buildXMLFileEdits(sia7, "BU_CATALOG_ID", oldName, newName));
      changes = changes.concat(this.chipIdEdits(sia7, oldName, newName));
    }

    return {
      documentChanges: changes,
    };
  }

  /** "X-SAP-UI2-PAGE:X-SAP-UI2-CATALOGPAGE:<catalog>:<tile>", only the catalog part */
  private chipIdEdits(obj: BusinessCatalogAppAssignment, oldName: string, newName: string): TextDocumentEdit[] {
    const xml = obj.getXMLFile();
    if (xml === undefined) {
      return [];
    }
    const changes: TextDocumentEdit[] = [];
    const search = ":" + oldName.toUpperCase() + ":";
    const rows = xml.getRawRows();
    for (let i = 0; i < rows.length; i++) {
      if (rows[i].includes("<CHIP_ID>") === false) {
        continue;
      }
      const index = rows[i].indexOf(search);
      if (index >= 0) {
        const range = Range.create(i, index + 1, i, index + 1 + oldName.length);
        changes.push(TextDocumentEdit.create({uri: xml.getFilename(), version: 1}, [TextEdit.replace(range, newName.toUpperCase())]));
      }
    }
    return changes;
  }

}

/** Business catalog app assignment (SIA7), named "<catalog>_<nnnn>" by the system */
export class RenameBusinessCatalogAppAssignment implements ObjectRenamer {
  private readonly reg: IRegistry;

  public constructor(reg: IRegistry) {
    this.reg = reg;
  }

  public buildEdits(obj: IObject, oldName: string, newName: string): WorkspaceEdit | undefined {
    if (!(obj instanceof BusinessCatalogAppAssignment)) {
      throw new Error("not a business catalog app assignment");
    }

    let changes: (TextDocumentEdit | CreateFile | RenameFile | DeleteFile)[] = [];
    const helper = new RenamerHelper(this.reg);
    changes = changes.concat(helper.buildXMLFileEdits(obj, "NAME", oldName, newName));
    changes = changes.concat(helper.buildXMLFileEdits(obj, "BU_CATALOG_APP_ID", oldName, newName));
    changes = changes.concat(helper.renameFiles(obj, oldName, newName));

    return {
      documentChanges: changes,
    };
  }

}
