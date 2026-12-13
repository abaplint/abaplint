import {IRegistry} from "../../_iregistry";
import {WorkspaceEdit, TextDocumentEdit, CreateFile, RenameFile, DeleteFile, TextEdit, Range} from "vscode-languageserver-types";
import {DataDefinition} from "../data_definition";
import {ObjectRenamer} from "./_object_renamer";
import {IObject} from "../_iobject";
import {RenamerHelper} from "./renamer_helper";
import {ABAPObject} from "../_abap_object";
import {IStatement} from "../../abap/2_statements/statements/_statement";
import {ClassDefinition, CommitEntities, ConvertKey, GetPermissions, ModifyEntities, RaiseEntityEvent, ReadEntities, SetLocks} from "../../abap/2_statements/statements";
import {StringToken, StringTemplate, StringTemplateBegin, StringTemplateEnd, StringTemplateMiddle} from "../../abap/1_lexer/tokens";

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
    }

    let changes: (TextDocumentEdit | CreateFile | RenameFile | DeleteFile)[] = [];
    const helper = new RenamerHelper(this.reg);
    changes = changes.concat(helper.buildXMLFileEdits(obj, "DDLNAME", oldName, newName));
    changes = changes.concat(this.renameCDSSources(oldName, newName));
    changes = changes.concat(helper.renameFiles(obj, oldName, newName));
    let references = this.renameCodeReferences(obj, oldName, newName);

    // the behavior definition of a root entity has the name of the entity, it is renamed with it
    const bdef = this.reg.getObject("BDEF", oldName);
    if (bdef !== undefined && this.reg.isDependency(bdef) === false) {
      changes = changes.concat(this.renameBehaviorXML(bdef, oldName, newName));
      changes = changes.concat(helper.renameFiles(bdef, oldName, newName));
      for (const clas of this.reg.getObjectsByType("CLAS")) {
        // the behavior pool and the event handler class name the behavior definition in their XML
        if (this.reg.isDependency(clas) === false) {
          changes = changes.concat(helper.buildXMLFileEdits(clas as ABAPObject, "CLSDEFINT", oldName, newName));
        }
      }
      references = references.concat(this.renameBehaviorReferences(oldName, newName, references));
      // from the end, so an edit does not move the positions of the edits after it in the same line
      references.sort((a, b) => b.edits[0].range.start.line - a.edits[0].range.start.line
        || b.edits[0].range.start.character - a.edits[0].range.start.character);
    }
    changes = changes.concat(references);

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

  /** the NAME and the name in the links and the source URI of the BDEF XML,
   *  in a link it is written lower case and can follow an encoded slash, "%2F" */
  private renameBehaviorXML(bdef: IObject, oldName: string, newName: string): TextDocumentEdit[] {
    const changes: TextDocumentEdit[] = [];
    const xml = bdef.getXMLFile();
    if (xml === undefined) {
      return changes;
    }
    const escaped = oldName.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
    const regex = new RegExp("(?:(?<=%2F)|(?<!\\w))" + escaped + "(?!\\w)", "gi");
    const rows = xml.getRawRows();
    for (let row = rows.length - 1; row >= 0; row--) {
      const found = Array.from(rows[row].matchAll(regex)).reverse();
      for (const m of found) {
        const range = Range.create(row, m.index!, row, m.index! + m[0].length);
        changes.push(TextDocumentEdit.create({uri: xml.getFilename(), version: 1},
                                             [TextEdit.replace(range, RenameDataDefinition.sameCase(m[0], newName))]));
      }
    }
    return changes;
  }

  /** the entity as behavior definition in ABAP: the EML statements, READ ENTITIES OF, MODIFY ENTITIES OF,
   *  COMMIT ENTITIES RESPONSE OF, the behavior pool, FOR BEHAVIOR OF, and the derived types and the handler
   *  methods, after a FOR, TYPE TABLE FOR CREATE, also with an association or an action, "name\\_assoc" and
   *  "name~action". A component after "-", "->", "=>" or "~" stays, the strings are left to the renaming of the literals */
  private renameBehaviorReferences(oldName: string, newName: string, done: TextDocumentEdit[]): TextDocumentEdit[] {
    const changes: TextDocumentEdit[] = [];
    const skip = new Set<string>();
    for (const d of done) {
      skip.add(d.textDocument.uri + ":" + d.edits[0].range.start.line + ":" + d.edits[0].range.start.character);
    }
    const upper = oldName.toUpperCase();
    for (const o of this.reg.getObjects()) {
      if (!(o instanceof ABAPObject) || this.reg.isDependency(o)) {
        continue;
      }
      for (const file of o.getABAPFiles()) {
        for (const statement of file.getStatements()) {
          const eml = RenameDataDefinition.isEML(statement.get());
          const tokens = statement.getTokens();
          let afterFor = false;
          for (let i = 0; i < tokens.length; i++) {
            const token = tokens[i];
            if (token.getStr().toUpperCase() === "FOR") {
              afterFor = true;
            }
            if (eml === false && afterFor === false) {
              continue;
            }
            if (token instanceof StringToken || token instanceof StringTemplate || token instanceof StringTemplateBegin
                || token instanceof StringTemplateMiddle || token instanceof StringTemplateEnd) {
              continue;
            }
            const str = token.getStr().toUpperCase();
            if (str !== upper && str.startsWith(upper + "~") === false && str.startsWith(upper + "\\") === false) {
              continue;
            }
            const previous = i > 0 ? tokens[i - 1] : undefined;
            if (previous !== undefined && ["-", "->", "=>", "~"].includes(previous.getStr())
                && previous.getEnd().equals(token.getStart())) {
              continue;
            }
            const line = token.getStart().getRow() - 1;
            const character = token.getStart().getCol() - 1;
            if (skip.has(file.getFilename() + ":" + line + ":" + character)) {
              continue;
            }
            skip.add(file.getFilename() + ":" + line + ":" + character);
            const range = Range.create(line, character, line, character + oldName.length);
            changes.push(TextDocumentEdit.create({uri: file.getFilename(), version: 1},
                                                 [TextEdit.replace(range, newName.toLowerCase())]));
          }
        }
      }
    }
    return changes;
  }

  private static isEML(s: IStatement): boolean {
    return s instanceof ReadEntities || s instanceof ModifyEntities || s instanceof CommitEntities || s instanceof ConvertKey
      || s instanceof GetPermissions || s instanceof SetLocks || s instanceof RaiseEntityEvent
      || s instanceof ClassDefinition;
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
