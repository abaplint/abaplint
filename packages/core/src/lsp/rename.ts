import * as LServer from "vscode-languageserver-types";
import {ITextDocumentPositionParams, IRenameParams} from "./_interfaces";
import {LSPUtils} from "./_lsp_utils";
import {IRegistry} from "../_iregistry";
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

    const cursor = LSPUtils.findCursor(this.reg, params);
    if (cursor === undefined) {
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
      // for "zif_foo~bar" only "bar" is renamed
      const tilde = placeholder.lastIndexOf("~");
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
    const refs = new References(this.reg).references(params);
    return this.buildEdits(refs, params.newName);
  }

  private renameMethod(params: IRenameParams): LServer.WorkspaceEdit | undefined {
    const refs = new References(this.reg).references(params);
    const def = new Definition(this.reg).find(params.textDocument, params.position);
    if (def) {
      refs.push(def);
    }
    return this.buildEdits(refs, params.newName);
  }

  private buildEdits(locations: LServer.Location[], newName: string): LServer.WorkspaceEdit {
    const workspace: LServer.WorkspaceEdit = {documentChanges: []};
    const done = new Set<string>();
    for (const l of locations) {
      const range = this.withoutPrefix(l);
      const key = l.uri + "_" + range.start.line + "_" + range.start.character;
      if (done.has(key)) {
        continue;
      }
      done.add(key);
      const doc: LServer.VersionedTextDocumentIdentifier = {uri: l.uri, version: 1};
      const edit = LServer.TextDocumentEdit.create(doc, [LServer.TextEdit.replace(range, newName)]);
      workspace.documentChanges?.push(edit);
    }
    return workspace;
  }

  /** for "zif_foo~bar" only "bar" is renamed, the interface prefix stays */
  private withoutPrefix(location: LServer.Location): LServer.Range {
    const range = location.range;
    const line = this.reg.getFileByName(location.uri)?.getRawRows()[range.start.line];
    if (line === undefined || range.start.line !== range.end.line) {
      return range;
    }
    const text = line.substring(range.start.character, range.end.character);
    const tilde = text.lastIndexOf("~");
    if (tilde < 0) {
      return range;
    }
    return LServer.Range.create(range.start.line, range.start.character + tilde + 1, range.end.line, range.end.character);
  }

}