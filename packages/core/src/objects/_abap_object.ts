import {AbstractObject} from "./_abstract_object";
import {xmlToArray, unescape} from "../xml_utils";
import {ABAPParser, IABAPParserOptions} from "../abap/abap_parser";
import {ABAPRelease, LanguageVersion} from "../version";
import {ISyntaxResult} from "../abap/5_syntax/_spaghetti_scope";
import {IParseResult} from "./_iobject";
import {ABAPFile} from "../abap/abap_file";
import {IRegistry} from "../_iregistry";

export interface ITextElements {[key: string]: {entry: string, maxLength: number}}
export interface ITranslationTextElements {language: string, textElements: ITextElements}

export abstract class ABAPObject extends AbstractObject {
  private parsed: readonly ABAPFile[];
  protected texts: {[id: string]: ITextElements} | undefined;
  private textsTranslations: ITranslationTextElements[] | undefined;
  private rawXMLCache: any | undefined;
  private parsing = false;
  /** the options of the parse that skipped the procedure bodies, undefined if none were skipped */
  private skippedWith: IABAPParserOptions | undefined = undefined;
  private procedureBodiesWanted = false;
  public syntaxResult: ISyntaxResult | undefined; // do not use this outside of SyntaxLogic class, todo: refactor

  public [Symbol.for("debug.description")](){
    return `${this.constructor.name} ${this.getName()}`;
  }
  public abstract getSequencedFiles(): readonly ABAPFile[];
  public abstract getDescription(): string | undefined;

  public constructor(name: string) {
    super(name);
    this.parsed = [];
    this.texts = undefined;
    this.rawXMLCache = undefined;
  }

  public static is(x: any): x is ABAPObject {
    return !!x && x instanceof ABAPObject;
  }

  public parse(release: ABAPRelease, globalMacros?: readonly string[], reg?: IRegistry,
               languageVersion: LanguageVersion = LanguageVersion.Normal): IParseResult {
    // an INCLUDE that leads back to this object while it is being parsed is not followed again
    if (this.isDirty() === false || this.parsing === true) {
      return {updated: false, runtime: 0};
    }

    // dependencies are assumed to be without syntax errors, and syntax and rules of the project use the definitions
    // of their procedures; a project program can INCLUDE a dependency include, the procedure bodies there are not
    // seen then; an editor showing the file asks for the bodies, see parseProcedureBodies()
    const skipProcedureBodies = this.procedureBodiesWanted === false
      && reg?.isDependency(this) === true
      && reg.getConfig().getGlobal().skipDependencyProcedures !== false;
    const result = this.runParser({release, globalMacros, reg, languageVersion, skipProcedureBodies});
    this.dirty = false;

    return {updated: true, runtime: result.runtime, runtimeExtra: result.runtimeExtra};
  }

  /** parses the procedure bodies if they were skipped, and keeps them in later parses; for the editor, which
   * shows the file and answers hover, definition and highlighting inside them. The files did not change and
   * the statements outside the bodies are the same, so definitions built from them stay */
  public parseProcedureBodies(): void {
    this.procedureBodiesWanted = true;
    if (this.skippedWith === undefined) {
      return;
    }
    this.syntaxResult = undefined;
    this.runParser({...this.skippedWith, skipProcedureBodies: false});
  }

  private runParser(options: IABAPParserOptions) {
    const abapFiles = this.getFiles().filter(f => f.getFilename().endsWith(".abap"));
    let result;
    this.parsing = true;
    try {
      result = new ABAPParser(options).parse(abapFiles);
    } finally {
      this.parsing = false;
    }
    this.parsed = result.output;
    this.old = result.issues;
    this.skippedWith = options.skipProcedureBodies === true ? options : undefined;
    return result;
  }

  public setDirty(): void {
    this.syntaxResult = undefined;
    this.texts = undefined;
    this.textsTranslations = undefined;
    this.rawXMLCache = undefined;
    this.parsed = [];
    super.setDirty();
  }

  private getParsedXML(): any | undefined {
    if (this.rawXMLCache === undefined) {
      this.rawXMLCache = this.parseRaw2() ?? null;
    }
    return this.rawXMLCache ?? undefined;
  }

  public getABAPFiles(): readonly ABAPFile[] {
    return this.parsed;
  }

  public getABAPFileByName(filename: string): ABAPFile | undefined {
    for (const p of this.parsed) {
      if (p.getFilename() === filename) {
        return p;
      }
    }
    return undefined;
  }

  public getMainABAPFile(): ABAPFile | undefined {
    const search = this.getName().replace(/\//g, "#").toLowerCase() + "." + this.getType().toLowerCase() + ".abap";
    const encodedSearch = search.replace(/#/g, "%23");
    for (const file of this.getABAPFiles()) {
      if (file.getFilename().endsWith(search) || file.getFilename().endsWith(encodedSearch)) {
        return file;
      }
    }
    // uri fallback,
    for (const file of this.getABAPFiles()) {
      if (file.getFilename().includes(".prog.screen_")) {
        continue;
      } else if (file.getFilename().endsWith(".abap")) {
        return file;
      }
    }
    return undefined;
  }

  public getTextSymbols(): ITextElements {
    if (this.texts === undefined) {
      this.findTexts(this.getParsedXML());
    }
    return this.texts!["I"] ?? {};
  }

  public getTextElements(): ITextElements {
    if (this.texts === undefined) {
      this.findTexts(this.getParsedXML());
    }
    const result: ITextElements = {};
    for (const elements of Object.values(this.texts!)) {
      Object.assign(result, elements);
    }
    return result;
  }

  public getTextElementsTranslations(): ITranslationTextElements[] {
    if (this.textsTranslations === undefined) {
      this.findTextsTranslations(this.getParsedXML());
    }
    return this.textsTranslations!;
  }

  protected findTexts(parsed: any) {
    this.texts = {};

    if (parsed?.abapGit?.["asx:abap"]?.["asx:values"]?.TPOOL?.item === undefined) {
      return;
    }

    for (const t of xmlToArray(parsed?.abapGit?.["asx:abap"]?.["asx:values"]?.TPOOL?.item)) {
      const id = typeof t?.ID === "string" ? t.ID.toUpperCase() : undefined;
      if (id === undefined) {
        continue;
      }

      if (id !== "R" && t.KEY === undefined) {
        continue;
      }

      const rawKey = t.KEY ?? t.ID;
      const key = typeof rawKey === "string" ? rawKey.toUpperCase() : undefined;
      if (key === undefined) {
        continue;
      }
      if (this.texts[id] === undefined) {
        this.texts[id] = {};
      }
      this.texts[id][key] = {entry: t.ENTRY ? unescape(t.ENTRY) : "", maxLength: parseInt(t.LENGTH, 10)};
    }
  }

  private findTextsTranslations(parsed: any): void {
    this.textsTranslations = [];

    const values = parsed?.abapGit?.["asx:abap"]?.["asx:values"]?.I18N_TPOOL?.item;
    if (values === undefined) {
      return;
    }

    for (const langItem of xmlToArray(values)) {
      const textElements: ITextElements = {};
      for (const item of xmlToArray(langItem.TEXTPOOL?.item)) {
        const rawKey = item.KEY ?? item.ID;
        const key = typeof rawKey === "string" ? rawKey.toUpperCase() : undefined;
        if (key !== undefined) {
          textElements[key] = {entry: unescape(item.ENTRY), maxLength: parseInt(item.LENGTH, 10)};
        }
      }
      this.textsTranslations.push({language: langItem.LANGUAGE, textElements});
    }
  }

}
