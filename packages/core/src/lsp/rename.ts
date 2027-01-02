import * as LServer from "vscode-languageserver-types";
import {ITextDocumentPositionParams, IRenameParams} from "./_interfaces";
import {LSPUtils} from "./_lsp_utils";
import {IRegistry} from "../_iregistry";
import * as Statements from "../abap/2_statements/statements";
import {ABAPObject} from "../objects/_abap_object";
import {LSPLookup} from "./_lookup";
import {TypedIdentifier} from "../abap/types/_typed_identifier";
import {ClassDefinition, InterfaceDefinition, MethodDefinition} from "../abap/types";
import {References} from "./references";
import {IFile} from "../files/_ifile";
import {Renamer} from "../objects/rename/renamer";
import {Definition} from "./definition";


export enum RenameType {
  GlobalClass = 1,
  Variable = 2,
  GlobalInterface = 3,
  Method = 4,
}

export interface IPrepareResult {
  range: LServer.Range,
  placeholder: string,
  type: RenameType,
  file: IFile,
}

export class Rename {
  private readonly reg: IRegistry;

  public constructor(reg: IRegistry) {
    this.reg = reg;
  }

  public prepareRename(params: ITextDocumentPositionParams): IPrepareResult | undefined {
    const file = LSPUtils.getABAPFile(this.reg, params.textDocument.uri);
    if (file === undefined) {
      return undefined;
    }
    const obj = this.reg.getObject(file.getObjectType(), file.getObjectName());
    if (!(obj instanceof ABAPObject)) {
      return undefined;
    }

    const cursor = LSPUtils.findCursor(file, params.position);
    if (cursor === undefined) {
      return undefined;
    }

    if (cursor.snode.get() instanceof Statements.Return
        && cursor.token.getStart().equals(cursor.snode.getFirstToken().getStart())) {
      // the keyword refers to the RETURNING parameter, but does not name it
      return undefined;
    }

    const range = LSPUtils.tokenToRange(cursor.token);
    let placeholder = cursor.token.getStr();
    if (placeholder.startsWith("!")) {
      placeholder = placeholder.substring(1);
      range.start.character += 1;
    }
    const lookup = LSPLookup.lookup(cursor, this.reg, obj);
    if (lookup?.definitionId instanceof TypedIdentifier || lookup?.definitionId instanceof MethodDefinition) {
      // for "lif~foo" only "foo" is renamed
      const tilde = placeholder.indexOf("~");
      if (tilde >= 0) {
        placeholder = placeholder.substring(tilde + 1);
        range.start.character += tilde + 1;
      }
    }

    if (lookup?.definitionId instanceof TypedIdentifier) {
      return {range, placeholder, type: RenameType.Variable, file};
    } else if (lookup?.definitionId instanceof ClassDefinition) {
      return {range, placeholder, type: RenameType.GlobalClass, file};
    } else if (lookup?.definitionId instanceof InterfaceDefinition) {
      return {range, placeholder, type: RenameType.GlobalInterface, file};
    } else if (lookup?.definitionId instanceof MethodDefinition) {
      return {range, placeholder, type: RenameType.Method, file};
    }

    return undefined;
  }

  public rename(params: IRenameParams): LServer.WorkspaceEdit | undefined {
    const prepare = this.prepareRename(params);
    if (prepare === undefined) {
      return undefined;
    }

    switch (prepare.type) {
      case RenameType.GlobalClass:
        return new Renamer(this.reg).buildEdits("CLAS", prepare.placeholder, params.newName);
      case RenameType.GlobalInterface:
        return new Renamer(this.reg).buildEdits("INTF", prepare.placeholder, params.newName);
      case RenameType.Variable:
        return this.renameVariable(params);
      case RenameType.Method:
        return this.renameMethod(params);
      default:
        return undefined;
    }
  }

////

  private renameVariable(params: IRenameParams): LServer.WorkspaceEdit | undefined {
    const workspace: LServer.WorkspaceEdit = {documentChanges: []};
    const refs = new References(this.reg).references(params, false);
    for (const r of refs) {
      const doc: LServer.VersionedTextDocumentIdentifier = {uri: r.uri, version: 1};
      const edit = LServer.TextDocumentEdit.create(doc, [LServer.TextEdit.replace(this.memberNameRange(r), params.newName)]);
      workspace.documentChanges?.push(edit);
    }
    return workspace;
  }

  private renameMethod(params: IRenameParams): LServer.WorkspaceEdit | undefined {
    const workspace: LServer.WorkspaceEdit = {documentChanges: []};
    const refs = new References(this.reg).references(params);
    for (const r of refs) {
      const doc: LServer.VersionedTextDocumentIdentifier = {uri: r.uri, version: 1};
      const edit = LServer.TextDocumentEdit.create(doc, [LServer.TextEdit.replace(this.memberNameRange(r), params.newName)]);
      workspace.documentChanges?.push(edit);
    }

    const def = new Definition(this.reg).find(params.textDocument, params.position);
    if (def) {
      const doc: LServer.VersionedTextDocumentIdentifier = {uri: def.uri, version: 1};
      const edit = LServer.TextDocumentEdit.create(doc, [LServer.TextEdit.replace(this.memberNameRange(def), params.newName)]);
      workspace.documentChanges?.push(edit);
    }

    return workspace;
  }

  /** for interface member references, eg. "lif~foo", only the member name part is renamed */
  private memberNameRange(loc: LServer.Location): LServer.Range {
    const row = this.reg.getFileByName(loc.uri)?.getRawRows()[loc.range.start.line];
    const tildeIndex = row?.substring(loc.range.start.character, loc.range.end.character).indexOf("~") ?? -1;
    if (tildeIndex < 0) {
      return loc.range;
    }
    return LServer.Range.create(
      loc.range.start.line,
      loc.range.start.character + tildeIndex + 1,
      loc.range.end.line,
      loc.range.end.character);
  }

}