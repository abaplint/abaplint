import {Comment} from "../abap/1_lexer/tokens";
import {Combi, regex, seq, starPrio} from "../abap/2_statements/combi";
import {ExpressionNode} from "../abap/nodes";
import {AbstractType} from "../abap/types/basic/_abstract_type";
import {CDSDetermineTypes} from "../cds/cds_determine_types";
import {DDIC} from "../ddic";
import {DDICTypeCache} from "../ddic_type_cache";
import {CDSLexer} from "../cds/cds_lexer";
import {defaultRelease} from "../version";
import {CDSParser} from "../cds/cds_parser";
import {
  CDSAnnotate, CDSAnnotation, CDSAs, CDSAssociation, CDSDefineProjection, CDSElement, CDSExtendView, CDSName,
  CDSPrefixedName, CDSRelation, CDSSelect, CDSWithParameters,
} from "../cds/expressions";
import {readParameterDeclarations, readRelation, readSources} from "../cds/_cds_nodes";
import {findNamed} from "../cds/_names";
import {IRegistry} from "../_iregistry";
import {AbstractObject} from "./_abstract_object";
import {IParseResult} from "./_iobject";

export type ParsedDataDefinition = {
  sqlViewName: string | undefined;
  definitionName: string | undefined;
  /** SOURCE_TYPE from the abapGit XML, eg. "W" view entity, "P" projection view, "V" DDIC-based view */
  sourceType: string | undefined;
  description: string | undefined;
  /** name is the name of the element, nameInSource the name in the source, if aliased via "as" */
  fields: {key: boolean, name: string, nameInSource?: string, prefix: string, annotations: string[]}[];
  /** type as written in the source without spaces, eg. "abap.char(10)" or a data element name */
  parameters: {name: string, type: string, annotations: string[]}[];
  sources: {name: string, as: string | undefined}[];
  associations: {name: string, as: string | undefined}[],
  /** associations declared in this definition and exposed in its element list, by element name */
  exposedAssociations: string[];
  relations: {name: string, as: string | undefined}[];
  tree: ExpressionNode | undefined;
};

export class DataDefinition extends AbstractObject {
  private parserError: boolean | undefined = undefined;
  private parsedData: ParsedDataDefinition | undefined = undefined;
  private readonly typeCache = new DDICTypeCache();
  private typeCacheData: ParsedDataDefinition | undefined = undefined;

  public getType(): string {
    return "DDLS";
  }

  public getAllowedNaming() {
    return {
      maxLength: 40,
      allowNamespace: true,
    };
  }

  public getSQLViewName(): string | undefined {
    this.parse();
    return this.parsedData?.sqlViewName;
  }

  public getDefinitionName(): string | undefined {
    this.parse();
    return this.parsedData?.definitionName;
  }

  public getDescription(): string | undefined {
    this.parse();
    return this.parsedData?.description;
  }

  /** SOURCE_TYPE from the abapGit XML, eg. "W" view entity, "P" projection view, "V" DDIC-based view */
  public getSourceType(): string | undefined {
    this.parse();
    return this.parsedData?.sourceType;
  }

  public parseType(reg: IRegistry): AbstractType {
    this.parse();
    const cached = this.typeCache.get();
    if (cached !== undefined && this.typeCacheData === this.parsedData) {
      return cached;
    }
    this.typeCacheData = this.parsedData;
    const ddic = new DDIC(reg);
    const type = new CDSDetermineTypes().parseType(ddic, this.parsedData!, this.getName());
    reg.getDDICReferences().setUsing(this, ddic.listFoundObjects().map(object => ({object})));
    return this.typeCache.set(type, ddic);
  }

  public getDDICTypeCache(): DDICTypeCache {
    return this.typeCache;
  }

  public getParsedData() {
    return this.parsedData;
  }

  /** true if the element list exposes an association declared in this definition */
  public exposesAssociation(name: string): boolean {
    this.parse();
    const upper = name.toUpperCase();
    return this.parsedData?.exposedAssociations.some(a => a.toUpperCase() === upper) === true;
  }

  public listSources() {
    this.parse();
    return this.parsedData?.sources;
  }

  public setDirty(): void {
    this.parsedData = undefined;
    this.typeCache.clear();
    this.typeCacheData = undefined;
    this.parserError = undefined;
    super.setDirty();
  }

  public findSourceFile() {
    return this.getFiles().find(f => f.getFilename().endsWith(".asddls") || f.getFilename().endsWith(".acds"));
  }

  public hasParserError() {
    return this.parserError;
  }

  public listKeys(): string[] {
    this.parse();

    const ret: string[] = [];
    for (const field of this.parsedData?.fields || []) {
      if (field.key === true) {
        ret.push(field.name);
      }
    }
    return ret;
  }

  public parse(): IParseResult {
    if (this.isDirty() === false) {
      return {updated: false, runtime: 0};
    }

    const start = Date.now();

    const ddls = this.parseRaw2()?.abapGit?.["asx:abap"]?.["asx:values"]?.DDLS;
    this.parsedData = {
      sqlViewName: undefined,
      definitionName: undefined,
      sourceType: typeof ddls?.SOURCE_TYPE === "string" ? ddls.SOURCE_TYPE.trim() : undefined,
      description: undefined,
      fields: [],
      parameters: [],
      sources: [],
      relations: [],
      associations: [],
      exposedAssociations: [],
      tree: undefined,
    };

    this.parsedData.tree = new CDSParser().parse(this.findSourceFile());
    const leadingAnnotations = this.findLeadingAnnotations(this.parsedData.tree);
    this.findSQLViewName(leadingAnnotations);
    this.parsedData.description = this.findDescription(leadingAnnotations, ddls?.DDTEXT);
    if (this.parsedData.tree) {
      for (const c of this.parsedData.tree?.getChildren() || []) {
        if (c.get() instanceof CDSAnnotation) {
          continue;
        }
        if (c instanceof ExpressionNode) {
          this.parsedData.definitionName = c.findFirstExpression(CDSName)?.concatTokens().replace(/ /g, "");
          break;
        }
      }
      this.findParameters(this.parsedData.tree);
      this.findSourcesAndRelations(this.parsedData.tree);
      this.findFieldNames(this.parsedData.tree);
    } else {
      this.parserError = true;
    }

    this.dirty = false;
    return {updated: true, runtime: Date.now() - start};
  }

  public getTree() {
    return this.parsedData?.tree;
  }

//////////

  /** annotations before the entity definition, ie. not the ones on elements or parameters */
  private findLeadingAnnotations(tree: ExpressionNode | undefined): readonly ExpressionNode[] {
    if (tree !== undefined) {
      return tree.findDirectExpressions(CDSAnnotation);
    }
    const file = this.findSourceFile();
    if (file === undefined) {
      return [];
    }
    // Keep header annotations available even when the definition body cannot be parsed.
    const tokens = CDSLexer.run(file).filter(t => !(t instanceof Comment));
    const leadingAnnotations = seq(starPrio(CDSAnnotation), starPrio(regex(/.*/)));
    return Combi.run(leadingAnnotations, tokens, defaultRelease)
      ?.filter((n): n is ExpressionNode => n instanceof ExpressionNode && n.get() instanceof CDSAnnotation) || [];
  }

  /** values of the leading annotations with the given name, as written in the source */
  private findLeadingAnnotationValues(annotations: readonly ExpressionNode[], name: string): string[] {
    const ret: string[] = [];
    for (const annotation of annotations) {
      const tokens = annotation.getTokens().map(t => t.getStr());
      const colon = tokens.indexOf(":");
      if (colon >= 0 && tokens.slice(0, colon).join("") === name) {
        ret.push(tokens.slice(colon + 1).join(" "));
      }
    }
    return ret;
  }

  private findSQLViewName(annotations: readonly ExpressionNode[]): void {
    for (const value of this.findLeadingAnnotationValues(annotations, "@AbapCatalog.sqlViewName")) {
      const match = value.match(/^'([\w/]+)'$/);
      if (match) {
        this.parsedData!.sqlViewName = match[1].toUpperCase();
        return;
      }
    }
  }

  /** entity level EndUserText.label annotation, with fallback to DDTEXT from the abapGit XML */
  private findDescription(annotations: readonly ExpressionNode[], ddtext: unknown): string | undefined {
    for (const value of this.findLeadingAnnotationValues(annotations, "@EndUserText.label")) {
      const match = value.match(/^'([\s\S]*)'$/);
      if (match) {
        return match[1].replace(/\\(['\\])/g, "$1");
      }
    }
    return typeof ddtext === "string" && ddtext !== "" ? ddtext : undefined;
  }

  private findFieldNames(tree: ExpressionNode) {
    let expr = tree.findFirstExpression(CDSSelect);
    if (expr === undefined) {
      expr = tree.findFirstExpression(CDSAnnotate);
    }
    if (expr === undefined) {
      expr = tree.findFirstExpression(CDSDefineProjection);
    }

    for (const e of expr?.findDirectExpressions(CDSElement) || []) {
      let prefix = "";
      let nameInSource: string | undefined = undefined;
      let found = e.findDirectExpression(CDSAs)?.findDirectExpression(CDSName);
      const list = e.findDirectExpression(CDSPrefixedName)?.findAllExpressions(CDSName);
      if (list !== undefined) {
        const tokens = e.getAllTokens().map(t => t.getStr().toUpperCase());
        const redirected = tokens.some((t, i) => t === "REDIRECTED" && tokens[i + 1] === "TO");
        if (list.length > 1 && redirected === false) {
          // "prefix.field" is looked up as "field" in "prefix", also when aliased via "as"
          prefix = list[0].concatTokens();
          nameInSource = list[list.length - 1].concatTokens();
        } else if (list.length === 1 && redirected === false) {
          // unprefixed "field" is looked up in the sources, also when aliased via "as"
          nameInSource = list[0].concatTokens();
        }
        if (found === undefined) {
          found = redirected === true ? list[0] : list[list.length - 1];
        }
      }
      if (found === undefined) {
        // typed virtual element: VIRTUAL <name> : <type>
        if (e.findDirectTokenByText("VIRTUAL") !== undefined) {
          found = e.findFirstExpression(CDSName);
        }
      }
      if (found === undefined) {
        continue;
      }

      const name = found?.concatTokens();
      if (findNamed(this.parsedData!.associations, name) !== undefined) {
        // associations are not part of the structure type, but can be used by consuming definitions
        this.parsedData!.exposedAssociations.push(name);
        continue;
      }

      const annotations: string[] = [];
      for (const a of e.findDirectExpressions(CDSAnnotation)) {
        annotations.push(a.concatTokens());
      }

      this.parsedData!.fields.push({
        name: name,
        nameInSource: nameInSource,
        annotations: annotations,
        prefix: prefix,
        key: e.findDirectTokenByText("KEY") !== undefined,
      });
    }
  }

  private findParameters(tree: ExpressionNode) {
    if (tree.get() instanceof CDSExtendView) {
      return;
    }
    const withParameters = tree.findDirectExpression(CDSWithParameters);
    if (withParameters === undefined) {
      return;
    }
    for (const p of readParameterDeclarations(withParameters)) {
      this.parsedData!.parameters.push({name: p.name, type: p.type, annotations: p.annotations});
    }
  }

  private findSourcesAndRelations(tree: ExpressionNode) {
    for (const source of readSources(tree)) {
      this.parsedData!.sources.push({name: source.name.toUpperCase(), as: source.alias?.toUpperCase()});
    }

    for (const e of tree.findAllExpressions(CDSRelation)) {
      const relation = readRelation(e);
      this.parsedData!.relations.push({name: relation.name, as: relation.alias});
    }

    for (const e of tree.findAllExpressions(CDSAssociation)) {
      const j = e.findDirectExpression(CDSRelation);
      if (j === undefined) {
        continue;
      }
      const relation = readRelation(j);
      this.parsedData!.associations.push({name: relation.name, as: relation.alias});
    }
  }
}
