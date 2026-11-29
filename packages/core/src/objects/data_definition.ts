import {Comment} from "../abap/1_lexer/tokens";
import {Combi, regex, seq, starPrio} from "../abap/2_statements/combi";
import {ExpressionNode} from "../abap/nodes";
import {AbstractType} from "../abap/types/basic/_abstract_type";
import {CDSDetermineTypes} from "../cds/cds_determine_types";
import {CDSLexer} from "../cds/cds_lexer";
import {defaultRelease} from "../version";
import {CDSParser} from "../cds/cds_parser";
import {
  CDSAnnotate, CDSAnnotation, CDSAs, CDSAssociation, CDSDefineProjection, CDSElement, CDSExtendView, CDSName,
  CDSPrefixedName, CDSRelation, CDSSelect, CDSSource, CDSWithParameters,
} from "../cds/expressions";
import {readParameterDeclarations, readSourceEntity} from "../cds/_cds_nodes";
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
  relations: {name: string, as: string | undefined}[];
  tree: ExpressionNode | undefined;
};

export class DataDefinition extends AbstractObject {
  private parserError: boolean | undefined = undefined;
  private parsedData: ParsedDataDefinition | undefined = undefined;
  private typeCache: AbstractType | undefined = undefined;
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
    if (this.typeCache === undefined || this.typeCacheData !== this.parsedData) {
      this.typeCacheData = this.parsedData;
      this.typeCache = new CDSDetermineTypes().parseType(reg, this.parsedData!, this.getName());
    }
    return this.typeCache;
  }

  public getParsedData() {
    return this.parsedData;
  }

  public listSources() {
    this.parse();
    return this.parsedData?.sources;
  }

  public setDirty(): void {
    this.parsedData = undefined;
    this.typeCache = undefined;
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
      if (this.parsedData?.associations.some(a =>
        a.name.toUpperCase() === name.toUpperCase() || a.as?.toUpperCase() === name.toUpperCase())) {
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

  /** the name of the entity, a path expression as written, eg. "I_FOO._ASSOC", as its target is not resolved */
  private sourceName(source: ExpressionNode): string {
    const entity = readSourceEntity(source);
    if (entity !== undefined && entity.kind !== "path") {
      return entity.name.toUpperCase();
    }
    return source.getFirstChild()?.concatTokens().toUpperCase().replace(/ /g, "") || "ERROR";
  }

  private findSourcesAndRelations(tree: ExpressionNode) {
    for (const e of tree.findAllExpressions(CDSSource)) {
      const name = this.sourceName(e);
      const as = e.findDirectExpression(CDSAs)?.findDirectExpression(CDSName)?.concatTokens().toUpperCase();
      this.parsedData!.sources.push({name, as});
    }

    for (const e of tree.findAllExpressions(CDSRelation)) {
      // For namespace-prefixed names like /PF1/C_VH_TRANSTYPE, getFirstToken() only yields "/".
      // Collect all tokens NOT part of the CDSAs child to reconstruct the full name.
      const asNode = e.findDirectExpression(CDSAs);
      const asTokenSet = new Set(
        asNode ? asNode.getTokens().map(t => `${t.getStart().getRow()}:${t.getStart().getCol()}`) : [],
      );
      const name = e.getTokens()
        .filter(t => !asTokenSet.has(`${t.getStart().getRow()}:${t.getStart().getCol()}`))
        .map(t => t.getStr())
        .join("") || "ERROR";
      const as = asNode?.findDirectExpression(CDSName)?.getFirstToken().getStr();
      this.parsedData!.relations.push({name, as});
    }

    for (const e of tree.findAllExpressions(CDSAssociation)) {
      const j = e.findDirectExpression(CDSRelation);
      if (j === undefined) {
        continue;
      }
      // CDSRelation: seq(opt(/NS/), entityName, opt(CDSAs))
      // For namespace-prefixed names like /PF1/C_VH_TRANSTYPE, getFirstToken() only yields "/"
      // Collect all tokens that are NOT part of the CDSAs child to reconstruct the full name
      const asNode = j.findDirectExpression(CDSAs);
      const asTokenSet = new Set(
        asNode ? asNode.getTokens().map(t => `${t.getStart().getRow()}:${t.getStart().getCol()}`) : [],
      );
      const name = j.getTokens()
        .filter(t => !asTokenSet.has(`${t.getStart().getRow()}:${t.getStart().getCol()}`))
        .map(t => t.getStr())
        .join("") || "ERROR";
      const as = asNode?.findDirectExpression(CDSName)?.getFirstToken().getStr();
      this.parsedData!.associations.push({
        name: name,
        as: as,
      });
    }
  }
}
