import {Version, LanguageVersion, ABAPRelease, VersionOldOrNew} from "./version";
import {IRule} from "./rules/_irule";

export interface IGlobalConfig {
  /** input files, glob format
   * @uniqueItems true
  */
  files: string | string[];
  skipGeneratedBOPFInterfaces?: boolean;
  /** Skips generated table maintenances, determined via TOBJ object */
  skipGeneratedFunctionGroups?: boolean;
  skipGeneratedGatewayClasses?: boolean;
  skipGeneratedPersistentClasses?: boolean;
  skipGeneratedProxyClasses?: boolean;
  skipGeneratedProxyInterfaces?: boolean;
  /** Skip parsing the statements in METHOD, FORM and FUNCTION bodies of dependencies, default true. Set it to false
   * for tools that need the dependencies in full, eg. the transpiler. Dependencies are assumed to be without
   * syntax errors. Project rules do not see the bodies in dependency includes that project programs INCLUDE */
  skipDependencyProcedures?: boolean;
  /** Skip .clas.testclasses.abap files of dependencies, default true */
  skipDependencyTestclasses?: boolean;
  /** Clone and parse dependencies specified in .apack-manifest.xml if it is present */
  useApackDependencies?: boolean;
  /** Do not report any issues for includes without main programs */
  skipIncludesWithoutMain?: boolean;
  /** Throw an error if multiple files with the same filename are added to the registry, ignores package.devc.xml */
  errorOnDuplicateFilenames?: boolean;
  /** list of files to exclude, these files are not added when running syntax check or any other rules, case insensitive regex.
   * The regex is tested against the full filename, which is the absolute path when running the command line interface.
   * There, a regex starting with "^/" and a name is also tested against the path relative to the folder of the
   * configuration file, like "files", eg. "^/src/legacy/". Dependencies are only tested by the full filename
   * @uniqueItems true
  */
  exclude?: string[];
  /** list of files to not report any issues for. An entry is a case insensitive regex, or an object with the regex
   * and the rules that are still reported for these files. The regex is tested like in "exclude"
   * @uniqueItems true
  */
  noIssues?: (string | INoIssues)[];
  /** A rule given as a config object keeps the default of every option the object leaves out, default false:
   * an option left out is undefined, which most rules read as off. Becomes the default behaviour in 3.0.0, see #543 */
  ruleOptionDefaults?: boolean;
}

export interface INoIssues {
  /** files to not report issues for, case insensitive regex */
  pattern: string;
  /** rule keys which are still reported for these files, eg. "parser_error" and "check_syntax" to check that
   * vendored code compiles without reporting its style. Default: none, no issues are reported
   * @uniqueItems true
  */
  except?: string[];
}

export interface IDependency {
  /** Url of a git repository */
  url?: string;
  /** Git branch */
  branch?: string;
  /** Name of local folder with dependencies */
  folder?: string;
  /** File search, glob pattern */
  files: string;
}

export interface ISyntaxSettings {
  /** ABAP language version */
  version?: VersionOldOrNew;
  /** Report error for objects in this regex namespace. Types not in namespace will be void. Case insensitive */
  errorNamespace: string;
  /** List of full named global constants (regex not possible)
   * @uniqueItems true
  */
  globalConstants?: string[];
  /** List of names to void in ambigious statements (regex not possible)
   * @uniqueItems true
  */
  ambigiousVoids?: string[];
  /** List of full named global macros (regex not possible)
   * @uniqueItems true
  */
  globalMacros?: string[];
}

export interface IRenameSettings {
  /** output folder, if value is empty or undefined the changes are written inline in the input folders */
  output?: string;
  /** list of regex, matches filenames to be skipped, case insensitive
   * @uniqueItems true
  */
  skip?: string[];
  /** also rename the old object names in string literals and string templates of the ABAP sources,
   * a name is matched as a whole word and keeps its case, disabled by default */
  literals?: boolean;
  /** also rename the URLs of renamed ICF nodes (SICF) in the pages of the BSP applications (WAPA),
   * eg. a data source in a manifest.json, a URL is matched as a whole path, disabled by default */
  urls?: boolean;
  /** also rename the objects of the dependencies that match an entry in names or a pattern, so the
   * references to them in the own files follow, the files of the dependencies are not written, disabled by default */
  dependencies?: boolean;
  /** Explicit new names, checked before the patterns: a listed object is renamed to exactly this name,
   * eg. a shorter one where a pattern would exceed the length limit of the object type
   * @uniqueItems true
  */
  names?: {
    /** Object type, example "CLAS", case insensitive */
    type: string,
    /** Object name, case insensitive */
    oldName: string,
    /** New name */
    newName: string,
  }[];
  /** List of rename patterns
   * @uniqueItems true
  */
  patterns: {
    /** Object type, example "CLAS", regex, case insensitive. "FUNC" matches the function modules of the function groups */
    type: string,
    /** Matches object name, regex, case insensitive. For a MIME object (SMIM), whose name is a GUID, it matches
     * the file name, the last part of its URL */
    oldName: string,
    /** new name, match groups from oldName regex can be used */
    newName: string,
  }[];
}

export interface IAbaplintAppSettings {
  /** Enable or disable observations, enabled by default */
  observations?: boolean,
}

export interface IConfig {
  /** Global settings */
  global: IGlobalConfig;
  /** External git dependencies used for syntax checks */
  dependencies?: IDependency[];
  /** Syntax settings */
  syntax: ISyntaxSettings;
  /** Automatic object rename settings, use with command line paramter "--rename" */
  rename?: IRenameSettings;
  /** abaplint.app settings, see https://docs.abaplint.app */
  app?: IAbaplintAppSettings;
  /** Settings for each rule, see https://rules.abaplint.org */
  rules: any;
  /** see https://abaplint.app */
  targetRules?: any;
}

export interface IConfiguration {
  getEnabledRules(): IRule[];
  get(): IConfig;
  getGlobal(): IGlobalConfig;
  /** @deprecated Use getRelease() instead. */
  getVersion(): Version;
  getRelease(): ABAPRelease;
  getLanguageVersion(): LanguageVersion;
  isOpenABAP(): boolean;
  getSyntaxSetttings(): ISyntaxSettings;
  readByRule(rule: string): any;
  readByKey(rule: string, key: string): any;
}
