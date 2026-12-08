import {IRegistry} from "../../_iregistry";
import {WorkspaceEdit, TextDocumentEdit, CreateFile, RenameFile, DeleteFile, TextEdit, Range} from "vscode-languageserver-types";
import {DataDefinition} from "../data_definition";
import {ObjectRenamer} from "./_object_renamer";
import {IObject} from "../_iobject";
import {RenamerHelper} from "./renamer_helper";

/** the CDS objects whose source can name a CDS entity, and so the renamed one */
const CDS_SOURCES = new Set(["DDLS", "DDLX", "DCLS", "BDEF", "SRVD"]);

export class RenameDataDefinition implements ObjectRenamer {
  private readonly reg: IRegistry;

  public constructor(reg: IRegistry) {
    this.reg = reg;
  }

  public buildEdits(obj: IObject, oldName: string, newName: string): WorkspaceEdit | undefined {
    if (!(obj instanceof DataDefinition)) {
      throw new Error("RenameDataDefinition, not a data definition");
    } else if (this.reg.getObject("BDEF", oldName) !== undefined) {
      throw new Error("RenameDataDefinition, " + oldName + " has a behavior definition of the same name, renaming BDEF is not supported");
    }

    let changes: (TextDocumentEdit | CreateFile | RenameFile | DeleteFile)[] = [];
    const helper = new RenamerHelper(this.reg);
    changes = changes.concat(helper.buildXMLFileEdits(obj, "DDLNAME", oldName, newName));
    changes = changes.concat(this.renameCDSSources(oldName, newName));
    changes = changes.concat(helper.renameFiles(obj, oldName, newName));
    changes = changes.concat(this.renameCodeReferences(obj, oldName, newName));

    return {
      documentChanges: changes,
    };
  }

  /** the entity name in the CDS sources: its own definition, select from, associations, extensions,
   *  metadata extensions, access controls, behavior and service definitions, also in a string like the
   *  entity of a value help. Matched as a whole name, case insensitive, the case of each occurrence is kept */
  private renameCDSSources(oldName: string, newName: string): TextDocumentEdit[] {
    const changes: TextDocumentEdit[] = [];
    const escaped = oldName.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
    const regex = new RegExp("(?<![\\w/])" + escaped + "(?![\\w/])", "gi");
    for (const o of this.reg.getObjects()) {
      if (CDS_SOURCES.has(o.getType()) === false || this.reg.isDependency(o)) {
        continue;
      }
      for (const file of o.getFiles()) {
        if (file.getFilename().toLowerCase().endsWith(".xml")) {
          continue;
        }
        const rows = file.getRawRows();
        // from the end, so an edit does not move the positions of the edits before it
        for (let row = rows.length - 1; row >= 0; row--) {
          const found = Array.from(rows[row].matchAll(regex)).reverse();
          for (const m of found) {
            const range = Range.create(row, m.index!, row, m.index! + m[0].length);
            changes.push(TextDocumentEdit.create({uri: file.getFilename(), version: 1},
                                                 [TextEdit.replace(range, RenameDataDefinition.sameCase(m[0], newName))]));
          }
        }
      }
    }
    return changes;
  }

  /** SELECT FROM, TYPE and the other DDIC references in ABAP, only where the entity name is written,
   *  a reference through the SQL view name stays */
  private renameCodeReferences(obj: DataDefinition, oldName: string, newName: string): TextDocumentEdit[] {
    const changes: TextDocumentEdit[] = [];
    const used = this.reg.getDDICReferences().listWhereUsed(obj);
    for (const u of used) {
      if (u.token === undefined || u.filename === undefined || u.token.getStr().toUpperCase() !== oldName.toUpperCase()) {
        continue;
      }
      const range = Range.create(
        u.token.getStart().getRow() - 1,
        u.token.getStart().getCol() - 1,
        u.token.getStart().getRow() - 1,
        u.token.getStart().getCol() - 1 + oldName.length);
      changes.push(TextDocumentEdit.create({uri: u.filename, version: 1}, [TextEdit.replace(range, newName.toLowerCase())]));
    }
    return changes;
  }

  private static sameCase(old: string, newName: string): string {
    if (old === old.toUpperCase()) {
      return newName.toUpperCase();
    } else if (old === old.toLowerCase()) {
      return newName.toLowerCase();
    }
    return newName;
  }

}
