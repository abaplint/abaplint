import {IObject} from "./objects/_iobject";
import {IConfiguration} from "./_config";
import {IFile} from "./files/_ifile";
import {IProgress} from "./progress";
import {Issue} from "./issue";
import {IDDICReferences} from "./_iddic_references";
import {IMSAGReferences} from "./_imsag_references";
import {IMacroReferences} from "./_imacro_references";
import {IDDICTypeContext} from "./_iddic_type_context";

export interface IRunInput {
  progress?: IProgress;
  outputPerformance?: boolean;
}

export interface IRegistry {
  parse(): IRegistry;
  parseAsync(input?: IRunInput): Promise<IRegistry>;

  clear(): void;

  // dependency operations
  addDependencies(files: readonly IFile[]): IRegistry;
  addDependency(file: IFile): IRegistry;
  removeDependency(obj: IObject): void;
  isDependency(obj: IObject): boolean;
  isFileDependency(filename: string): boolean;

  findIssues(input?: IRunInput): readonly Issue[];
  findIssuesObject(iobj: IObject): readonly Issue[];

  // miscellaneous
  inErrorNamespace(name: string): boolean;
  getDDICReferences(): IDDICReferences;
  getMSAGReferences(): IMSAGReferences;
  getMacroReferences(): IMacroReferences;
  getDDICTypeContext(): IDDICTypeContext;

  // config operations
  getConfig(): IConfiguration;
  setConfig(conf: IConfiguration): IRegistry;

  // object operations
  /** Get all objects, including dependencies */
  getObjects(): Generator<IObject, void, undefined>;
  /** Get objects by type, including dependencies */
  getObjectsByType(type: string): Generator<IObject, void, undefined>;
  /** Get number of objects in the registry */
  getObjectCount(): {total: number, normal: number, dependencies: number};
  getFirstObject(): IObject | undefined;
  getObject(type: string | undefined, name: string | undefined): IObject | undefined;

  // file operations
  findObjectForFile(file: IFile): IObject | undefined;
  addFile(file: IFile): IRegistry;
  updateFile(file: IFile): IRegistry;
  removeFile(file: IFile): IRegistry;
  addFiles(files: readonly IFile[]): IRegistry;
  getFileByName(filename: string): IFile | undefined;
  getFiles(): Generator<IFile, void, undefined>;
}