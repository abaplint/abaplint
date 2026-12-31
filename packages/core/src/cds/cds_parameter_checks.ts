import {AbstractToken} from "../abap/1_lexer/tokens/abstract_token";
import {ExpressionNode} from "../abap/nodes";
import {DDIC} from "../ddic";
import {CDSParameterDeclaration, compactName, parameterReference, readParameterDeclarations, readSources} from "./_cds_nodes";
import {
  CDSParameter, CDSParameterFinding, findEntityParameters, matchParameters, missingParameterMessage, SuppliedParameter,
  unknownParameterMessage,
} from "./_parameters";
import {SourceLookup} from "./_source_lookup";
import {CDSExtendView, CDSName, CDSPrefixedName, CDSWithParameters} from "./expressions";

/** checks of the parameters of a CDS entity, the references to them, and the parameters passed to its sources */
export class CDSParameterChecks {
  private readonly ddic: DDIC;
  private readonly sources: SourceLookup;

  public constructor(ddic: DDIC, sources: SourceLookup) {
    this.ddic = ddic;
    this.sources = sources;
  }

  public run(tree: ExpressionNode): CDSParameterFinding[] {
    const withParameters = tree.findDirectExpression(CDSWithParameters);
    const declared = withParameters === undefined ? [] : readParameterDeclarations(withParameters);
    return [
      ...this.checkDeclarations(declared),
      ...this.checkReferences(tree, declared),
      ...this.checkSources(tree),
    ];
  }

  /** the names of the parameters are unique */
  private checkDeclarations(declared: readonly CDSParameterDeclaration[]): CDSParameterFinding[] {
    const ret: CDSParameterFinding[] = [];
    const seen = new Set<string>();
    for (const p of declared) {
      if (seen.has(p.name.toUpperCase())) {
        ret.push({token: p.nameNode.getFirstToken(), message: `CDS parameter "${p.name}" declared more than once`});
      }
      seen.add(p.name.toUpperCase());
    }
    return ret;
  }

  /** "$parameters.name" and the obsolete ":name" must name a parameter of the entity */
  private checkReferences(tree: ExpressionNode, declaredParameters: readonly CDSParameterDeclaration[]): CDSParameterFinding[] {
    if (tree.get() instanceof CDSExtendView) {
      // an extension refers to the parameters of the extended entity
      return [];
    }
    const declared = new Set(declaredParameters.map(p => p.name.toUpperCase()));

    const references: {name: string, token: AbstractToken}[] = [];
    for (const prefixed of tree.findAllExpressionsRecursive(CDSPrefixedName)) {
      const names = prefixed.findDirectExpressions(CDSName);
      const name = names.length === 2 ? parameterReference(compactName(names[0]), compactName(names[1])) : undefined;
      if (name !== undefined) {
        references.push({name, token: names[1].getFirstToken()});
      }
    }
    // ":name" is a CDSName, it can be used wherever a name can
    for (const n of tree.findAllExpressionsRecursive(CDSName)) {
      const name = parameterReference("", compactName(n));
      if (name !== undefined) {
        references.push({name, token: n.getAllTokens()[1]});
      }
    }

    return references
      .filter(r => declared.has(r.name.toUpperCase()) === false)
      .map(r => ({token: r.token, message: `CDS parameter "${r.name}" not found`}));
  }

  /** each parameter of a source needs an actual parameter, @Environment.systemField has no effect in CDS,
   * tables and DDIC views have no parameters */
  private checkSources(tree: ExpressionNode): CDSParameterFinding[] {
    const ret: CDSParameterFinding[] = [];
    for (const {entity} of readSources(tree)) {
      if (entity.kind === "function" || this.sources.find(entity.name).object === undefined) {
        continue;
      }
      const declared = findEntityParameters(this.ddic.lookupTableOrView2(entity.name), entity.name);
      if (declared === undefined) {
        continue;
      }
      const match = matchParameters(declared, entity.parameters.map(p => ({node: p, name: compactName(p)})));
      ret.push(...this.unknownParameters(match.supplied, entity.name, declared));
      if (match.missing.length > 0) {
        ret.push({token: entity.token, message: missingParameterMessage(match.missing[0], entity.name)});
      }
    }
    return ret;
  }

  /** each supplied name which is not declared, for a source without parameters only the first */
  private unknownParameters(supplied: SuppliedParameter<ExpressionNode>[], entity: string,
                            declared: readonly CDSParameter[]): CDSParameterFinding[] {
    const unknown = supplied
      .filter(s => s.declaration === undefined)
      .map(s => ({token: s.node.getFirstToken(), message: unknownParameterMessage(s.name, entity, declared)}));
    return declared.length === 0 ? unknown.slice(0, 1) : unknown;
  }
}
