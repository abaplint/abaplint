import {WorkspaceEdit, TextDocumentEdit, CreateFile, RenameFile, DeleteFile, TextEdit, Range} from "vscode-languageserver-types";
import {IRegistry} from "../../_iregistry";
import {ServiceDefinition} from "../service_definition";
import {ObjectRenamer} from "./_object_renamer";
import {RenamerHelper} from "./renamer_helper";
import {IObject} from "../_iobject";
import {IFile} from "../../files/_ifile";

/** service definition, the service bindings (SRVB) that publish it follow */
export class RenameServiceDefinition implements ObjectRenamer {
  private readonly reg: IRegistry;

  public constructor(reg: IRegistry) {
    this.reg = reg;
  }

  public buildEdits(obj: IObject, oldName: string, newName: string): WorkspaceEdit | undefined {
    if (!(obj instanceof ServiceDefinition)) {
      throw new Error("RenameServiceDefinition, not a service definition");
    }

    let changes: (TextDocumentEdit | CreateFile | RenameFile | DeleteFile)[] = [];
    const helper = new RenamerHelper(this.reg);
    // the NAME and the SOURCE_URI of the XML, "define service NAME" in the source
    for (const file of obj.getFiles()) {
      changes = changes.concat(RenameServiceDefinition.renameWholeName(file, oldName, newName));
    }
    changes = changes.concat(helper.renameFiles(obj, oldName, newName));

    for (const binding of this.reg.getObjectsByType("SRVB")) {
      const xml = binding.getXMLFile();
      if (xml === undefined || this.reg.isDependency(binding)) {
        continue;
      }
      changes = changes.concat(RenameServiceDefinition.renameServiceReference(xml, oldName, newName));
    }

    return {
      documentChanges: changes,
    };
  }

  /** the name as a whole word, case insensitive, the case of each occurrence is kept */
  public static renameWholeName(file: IFile, oldName: string, newName: string): TextDocumentEdit[] {
    const changes: TextDocumentEdit[] = [];
    const escaped = oldName.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
    const regex = new RegExp("(?<!\\w)" + escaped + "(?!\\w)", "gi");
    const rows = file.getRawRows();
    // from the end, so an edit does not move the positions of the edits before it
    for (let row = rows.length - 1; row >= 0; row--) {
      const found = Array.from(rows[row].matchAll(regex)).reverse();
      for (const m of found) {
        const range = Range.create(row, m.index!, row, m.index! + m[0].length);
        changes.push(TextDocumentEdit.create({uri: file.getFilename(), version: 1},
                                             [TextEdit.replace(range, RenameServiceDefinition.sameCase(m[0], newName))]));
      }
    }
    return changes;
  }

  /** in the XML of a service binding, the SRVD_REF of a service: its NAME and its URI,
   *  ".../srvd/sources/name", where the name is lower case */
  private static renameServiceReference(xml: IFile, oldName: string, newName: string): TextDocumentEdit[] {
    const changes: TextDocumentEdit[] = [];
    const escaped = oldName.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
    const regexes = [
      new RegExp("(?<=<NAME>)" + escaped + "(?=</NAME>)", "gi"),
      new RegExp("(?<=/srvd/sources/)" + escaped + "(?=</URI>)", "gi"),
    ];
    const rows = xml.getRawRows();
    let inReference = false;
    for (let row = 0; row < rows.length; row++) {
      if (rows[row].includes("<SRVD_REF>")) {
        inReference = true;
      }
      if (inReference) {
        for (const regex of regexes) {
          for (const m of Array.from(rows[row].matchAll(regex)).reverse()) {
            const range = Range.create(row, m.index!, row, m.index! + m[0].length);
            changes.push(TextDocumentEdit.create({uri: xml.getFilename(), version: 1},
                                                 [TextEdit.replace(range, RenameServiceDefinition.sameCase(m[0], newName))]));
          }
        }
      }
      if (rows[row].includes("</SRVD_REF>")) {
        inReference = false;
      }
    }
    return changes;
  }

  public static sameCase(old: string, newName: string): string {
    if (old === old.toUpperCase()) {
      return newName.toUpperCase();
    } else if (old === old.toLowerCase()) {
      return newName.toLowerCase();
    }
    return newName;
  }

}
