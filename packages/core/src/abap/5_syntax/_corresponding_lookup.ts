import {ExpressionNode, TokenNode} from "../nodes";
import * as Expressions from "../2_statements/expressions";
import {AbstractType} from "../types/basic/_abstract_type";
import {AbstractToken} from "../1_lexer/tokens/abstract_token";
import {SyntaxInput, syntaxIssue} from "./_syntax_input";
import {Dash, InstanceArrow} from "../1_lexer/tokens";
import {AnyType, CharacterType, DataType, ITableKey, StringType, StructureType, TableAccessType, TableType, UnknownType,
  VoidType, XStringType} from "../types/basic";
import {TypeUtils} from "./_type_utils";
import {ComponentName} from "./expressions/component_name";
import {offsetLengthType} from "./expressions/_substring";
import {characterLikeLength} from "./_character_start";
import {findConstant} from "./_constant_operand";
import {ObjectOriented} from "./_object_oriented";
import {elementaryComponents} from "./_itab_where";

type Children = readonly (ExpressionNode | TokenNode)[];

/** a pair of USING, "s1 = t1", s1 is a component of the lookup table and t1 one of the table in front of FROM */
type Pair = {key: Children, component: ExpressionNode};

/** The lookup form of CORRESPONDING, "itab FROM lookup_tab USING [KEY key_name] s1 = t1 s2 = t2 ..." */
export class CorrespondingLookup {
  private readonly node: ExpressionNode;
  private readonly input: SyntaxInput;

  public constructor(node: ExpressionNode, input: SyntaxInput) {
    this.node = node;
    this.input = input;
  }

  /** reports the first problem only, but all pairs with incompatible types */
  public check(table: AbstractType | undefined, lookup: AbstractType | undefined, target: AbstractType | undefined): void {
    const before = this.input.issues.length;
    const steps = [
      () => this.checkAdditions(),
      () => this.checkTables(table, lookup, target),
      () => this.checkPairs(table, lookup),
      () => this.checkRowType(table),
      () => this.checkKey(lookup),
    ];
    for (const step of steps) {
      step();
      if (this.input.issues.length > before) {
        return;
      }
    }
  }

  private report(token: AbstractToken, message: string): void {
    this.input.issues.push(syntaxIssue(this.input, token, "CORRESPONDING, " + message));
  }

  /** the lookup form has no BASE, APPENDING and DEEP, and its mapping rules have no DEFAULT and DISCARDING DUPLICATES */
  private checkAdditions(): void {
    const base = this.node.findDirectExpression(Expressions.CorrespondingBodyBase);
    const deep = this.node.findDirectTokenByText("DEEP");
    if (base !== undefined) {
      const name = base.getFirstToken().getStr().toUpperCase();
      return this.report(base.getFirstToken(), `${name} is not possible together with a lookup table`);
    } else if (deep !== undefined) {
      return this.report(deep, "DEEP is not possible together with a lookup table");
    }

    for (const mapping of this.node.findAllExpressionsRecursive(Expressions.CorrespondingBodyMapping)) {
      for (const [text, name] of [["DEFAULT", "DEFAULT"], ["DISCARDING", "DISCARDING DUPLICATES"]]) {
        const token = mapping.findDirectTokenByText(text);
        if (token !== undefined) {
          return this.report(token, `${name} is not possible in the MAPPING together with a lookup table`);
        }
      }
    }
  }

  /** both sources and the target must be internal tables */
  private checkTables(table: AbstractType | undefined, lookup: AbstractType | undefined, target: AbstractType | undefined): void {
    const sources = this.node.findDirectExpressions(Expressions.Source);
    for (const [source, type] of [[sources[0], table], [sources[1], lookup]] as const) {
      // the name of a table with a header line is the header line
      if (isKnown(type) && (!(type instanceof TableType) || type.isWithHeader())) {
        return this.report(source.getFirstToken(), `"${source.concatTokens()}" is not an internal table`);
      }
    }
    if (isKnown(target) && !(target instanceof TableType)) {
      this.report(this.node.getFirstToken(), "the target must be an internal table when a lookup table is used");
    }
  }

  private pairs(): Pair[] {
    const ret: Pair[] = [];
    let key: (ExpressionNode | TokenNode)[] = [];
    for (const child of this.node.getChildren()) {
      if (child.get() instanceof Expressions.ComponentName || child.get() instanceof Dash) {
        key.push(child);
      } else if (child instanceof ExpressionNode && child.get() instanceof Expressions.ComponentChain) {
        ret.push({key, component: child});
        key = [];
      }
    }
    return ret;
  }

  /** a component of the lookup table is compared with one of itab without conversion, so the types must be compatible */
  private checkPairs(table: AbstractType | undefined, lookup: AbstractType | undefined): void {
    const tableRow = table instanceof TableType ? table.getRowType() : undefined;
    const lookupRow = lookup instanceof TableType ? lookup.getRowType() : undefined;

    for (const {key, component} of this.pairs()) {
      const before = this.input.issues.length;
      const keyType = this.componentType(lookupRow, key);
      if (this.input.issues.length > before) {
        continue;
      }
      // rows which are not structured are reported in checkRowType
      const row = tableRow instanceof StructureType || isTableLine(component) ? tableRow : undefined;
      const type = this.componentType(row, component.getChildren());
      if (this.input.issues.length === before
          && new TypeUtils(this.input.scope).isComponentCompatible(type, keyType) === false) {
        this.report(component.getFirstToken(), `the type of "${component.concatTokens()
        }" is not compatible with the type of "${concat(key)}" of the lookup table`);
      }
    }
  }

  /** only the rows of itab must be structured, the lookup table and the target can have elementary rows */
  private checkRowType(table: AbstractType | undefined): void {
    const row = table instanceof TableType ? table.getRowType() : undefined;
    if (isKnown(row) && !(row instanceof StructureType)) {
      const token = this.node.findDirectExpression(Expressions.Source)!.getFirstToken();
      this.report(token, isAny(row)
        ? "the row type of the table in front of FROM is generic, its components are not known"
        : "the row type of the table in front of FROM is not a structure");
    }
  }

  /** a sorted or hashed key of the lookup table is used, the components in USING are exactly those of the key */
  private checkKey(lookup: AbstractType | undefined): void {
    const primary = lookup instanceof TableType ? lookup.getOptions().primaryKey : undefined;
    if (!(lookup instanceof TableType) || primary === undefined) {
      // the keys are not known
      return;
    }

    const source = this.node.findDirectExpressions(Expressions.Source)[1];
    const nameNode = this.node.findDirectExpression(Expressions.SimpleName);
    const name = nameNode?.concatTokens().toUpperCase();
    let key: ITableKey | undefined = primary;
    if (nameNode && name && name !== "PRIMARY_KEY" && name !== primary.alias?.toUpperCase()) {
      key = lookup.findSecondaryKey(name);
      if (key === undefined) {
        return this.report(nameNode.getFirstToken(), `"${source.concatTokens()}" has no key "${nameNode.concatTokens()}"`);
      }
    } else if (primary.type !== TableAccessType.sorted && primary.type !== TableAccessType.hashed) {
      return this.report(source.getFirstToken(), `a sorted or hashed key of "${source.concatTokens()}" is needed`);
    }

    if (key.keyFields.length > 0) {
      this.checkKeyComponents(key, lookup.getRowType());
    }
  }

  private checkKeyComponents(key: ITableKey, row: AbstractType): void {
    // a structured component stands for its elementary components, in the key and in USING alike
    const needed = key.keyFields.flatMap(f => elementaryComponents(f.toUpperCase(), row));
    const given = new Set<string>();
    for (const pair of this.pairs()) {
      if (!isKnown(this.componentType(row, pair.key))) {
        return;
      }
      const name = concat(pair.key);
      const components = elementaryComponents(name.toUpperCase(), row);
      if (components.some(c => given.has(c))) {
        return this.report(pair.key[0].getFirstToken(), `the key component "${name}" is specified twice`);
      } else if (components.some(c => needed.includes(c) === false)) {
        return this.report(pair.key[0].getFirstToken(), `"${name}" is not a component of the key "${key.name}"`);
      }
      components.forEach(c => given.add(c));
    }

    const missing = needed.find(c => given.has(c) === false);
    if (missing !== undefined) {
      const using = this.node.findDirectTokenByText("USING")!;
      this.report(using, `the component "${missing.toLowerCase()}" of the key "${key.name}" is missing in USING`);
    }
  }

  /** the type of a component of the row, "s-a" or "k+1(2)", undefined if not known or if an issue is reported */
  private componentType(row: AbstractType | undefined, chain: Children): AbstractType | undefined {
    const isSubstring = (c: ExpressionNode | TokenNode): c is ExpressionNode =>
      c.get() instanceof Expressions.FieldOffset || c.get() instanceof Expressions.FieldLength;
    const names = chain.filter(c => !isSubstring(c));

    // only components of the row itself, no "ref->a", "tab[ 1 ]" and "tab[]"
    if (names.some(c => !(c.get() instanceof Expressions.ComponentName) && c.concatTokens() !== "-")) {
      this.report(chain[0].getFirstToken(), `"${concat(names)}" is not a component of the row`);
      return undefined;
    }

    let type = this.namedType(row, names);
    for (const substring of chain.filter(isSubstring)) {
      const before = this.input.issues.length;
      // a part of a flat character-like structure is a character field
      const length = type instanceof StructureType ? characterLikeLength(type) : undefined;
      const part = offsetLengthType(length ? new CharacterType(length) : type, substring, chain, this.input);
      if (this.input.issues.length > before || this.reportVariable(substring)) {
        return undefined;
      } else if (type instanceof StringType || type instanceof XStringType) {
        this.report(chain[0].getFirstToken(), `an offset or length is not possible for "${concat(names)}" of type string or xstring`);
        return undefined;
      }
      type = part instanceof StructureType ? undefined : part;
    }
    return type;
  }

  private namedType(row: AbstractType | undefined, names: Children): AbstractType | undefined {
    let type = row;
    for (let i = 0; i < names.length; i++) {
      if (!(names[i].get() instanceof Expressions.ComponentName)) {
        continue;
      }
      const dashed = ComponentName.findDashed(type, names, i);
      if (dashed) {
        type = dashed.type;
        i = dashed.last;
        continue;
      } else if (names.length === 1 && isTableLine(names[0]) && !isAny(type)) {
        return type;
      } else if (!isKnown(type)) {
        return undefined;
      }
      const component: AbstractType | undefined = type instanceof StructureType
        ? type.getComponentByName(names[i].concatTokens()) : undefined;
      if (component === undefined) {
        this.report(names[i].getFirstToken(), `component "${concat(names)}" not found in the row type`);
        return undefined;
      }
      type = component;
    }
    return type;
  }

  /** the types of the pairs are static, so an offset or length is a number or a constant */
  private reportVariable(substring: ExpressionNode): boolean {
    const field = substring.findDirectExpression(Expressions.SimpleFieldChain2);
    if (field === undefined || findConstant(field, this.input) !== undefined) {
      return false;
    }

    const children = field.getChildren();
    const name = children[0].concatTokens();
    if (children.some(c => c.get() instanceof InstanceArrow)) {
      // can be a constant of the class, which is not looked up here
      return false;
    } else if (children[0].get() instanceof Expressions.ClassName) {
      const def = this.input.scope.findObjectDefinition(name);
      if (new ObjectOriented(this.input.scope).searchAttributeName(def, children[2]?.concatTokens()) === undefined) {
        return false;
      }
    } else if (this.input.scope.findVariable(name) === undefined) {
      return false;
    }

    this.report(field.getFirstToken(), `"${field.concatTokens()}" is not a constant, the offset or length in USING must be static`);
    return true;
  }
}

function concat(nodes: Children): string {
  return nodes.map(n => n.concatTokens()).join("");
}

function isTableLine(node: ExpressionNode | TokenNode): boolean {
  return node.concatTokens().toUpperCase() === "TABLE_LINE";
}

function isAny(type: AbstractType | undefined): boolean {
  return type instanceof AnyType || type instanceof DataType;
}

function isKnown(type: AbstractType | undefined): boolean {
  return type !== undefined && !(type instanceof VoidType) && !(type instanceof UnknownType);
}
