import {WorkspaceEdit, TextDocumentEdit, CreateFile, RenameFile, DeleteFile, Range, TextEdit} from "vscode-languageserver-types";
import {IRegistry} from "../../_iregistry";
import {PushChannel} from "../push_channel";
import {MessagingChannel} from "../messaging_channel";
import {ObjectRenamer} from "./_object_renamer";
import {RenamerHelper} from "./renamer_helper";
import {IObject} from "../_iobject";

/** ABAP push channel application (SAPC): the APPLICATION_ID and the last part of its PATH,
 *  /sap/bc/apc/sap/zfoo becomes /sap/bc/apc/sap/zbar. The ICF node of the path is a SICF object
 *  of its own */
export class RenamePushChannel implements ObjectRenamer {
  private readonly reg: IRegistry;

  public constructor(reg: IRegistry) {
    this.reg = reg;
  }

  public buildEdits(obj: IObject, oldName: string, newName: string): WorkspaceEdit | undefined {
    if (!(obj instanceof PushChannel)) {
      throw new Error("not a push channel application");
    }

    let changes: (TextDocumentEdit | CreateFile | RenameFile | DeleteFile)[] = [];
    const helper = new RenamerHelper(this.reg);
    changes = changes.concat(helper.buildXMLFileEdits(obj, "APPLICATION_ID", oldName, newName));
    changes = changes.concat(this.pathEdits(obj, oldName, newName));
    changes = changes.concat(helper.renameFiles(obj, oldName, newName));

    return {
      documentChanges: changes,
    };
  }

  private pathEdits(obj: PushChannel, oldName: string, newName: string): TextDocumentEdit[] {
    const xml = obj.getXMLFile();
    if (xml === undefined) {
      return [];
    }
    const oldEnd = "/" + oldName.toLowerCase().replace(/^\//, "") + "</PATH>";
    const newEnd = "/" + newName.toLowerCase().replace(/^\//, "") + "</PATH>";
    const changes: TextDocumentEdit[] = [];
    const rows = xml.getRawRows();
    for (let i = 0; i < rows.length; i++) {
      const index = rows[i].indexOf(oldEnd);
      if (index >= 0 && rows[i].includes("<PATH>")) {
        const range = Range.create(i, index, i, index + oldEnd.length);
        changes.push(TextDocumentEdit.create({uri: xml.getFilename(), version: 1}, [TextEdit.replace(range, newEnd)]));
      }
    }
    return changes;
  }

}

/** ABAP messaging channel application (SAMC), every APPLICATION_ID of the header, the texts,
 *  the channels and their authorizations */
export class RenameMessagingChannel implements ObjectRenamer {
  private readonly reg: IRegistry;

  public constructor(reg: IRegistry) {
    this.reg = reg;
  }

  public buildEdits(obj: IObject, oldName: string, newName: string): WorkspaceEdit | undefined {
    if (!(obj instanceof MessagingChannel)) {
      throw new Error("not a messaging channel application");
    }

    let changes: (TextDocumentEdit | CreateFile | RenameFile | DeleteFile)[] = [];
    const helper = new RenamerHelper(this.reg);
    changes = changes.concat(helper.buildXMLFileEdits(obj, "APPLICATION_ID", oldName, newName));
    changes = changes.concat(helper.renameFiles(obj, oldName, newName));

    return {
      documentChanges: changes,
    };
  }

}
