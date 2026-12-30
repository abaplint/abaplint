import {ExpressionNode, TokenNode} from "../nodes";
import * as Expressions from "../2_statements/expressions";
import {AbstractType} from "../types/basic/_abstract_type";
import {CharacterType, StructureType, TableType, UnknownType, VoidType} from "../types/basic";
import {SyntaxInput, syntaxIssue} from "./_syntax_input";
import {ComponentName} from "./expressions/component_name";

type Node = ExpressionNode | TokenNode;

/** "t1 = s1" or "t1 = DEFAULT val", in parentheses it is followed by its own MAPPING and EXCEPT */
type Rule = {target: Node, source?: ExpressionNode, nested?: Level};

/** the MAPPING and EXCEPT of the operands, or of a component in parentheses */
type Level = {rules: Rule[], except: Node[], all?: Node};

/** The names in MAPPING and EXCEPT of CORRESPONDING. The left side of a rule and the names behind EXCEPT are components
 *  of the target, the right side is a component of the source */
export class CorrespondingMapping {
  private readonly node: ExpressionNode;
  private readonly input: SyntaxInput;

  public constructor(node: ExpressionNode, input: SyntaxInput) {
    this.node = node;
    this.input = input;
  }

  /** reports the first problem only, "sources" are the operand and the lookup table, if there is one */
  public check(sources: readonly (AbstractType | undefined)[], target: AbstractType | undefined): void {
    if (this.node.findDirectTokenByText("CONTROL") !== undefined
        || this.node.findDirectTokenByText("ENTITY") !== undefined) {
      return;
    }

    const level = this.parse(this.node.getChildren());
    if (this.node.findDirectTokenByText("FROM") !== undefined) {
      // the values come from the lookup table and are written to the rows of the first table, whatever the target is
      this.checkLevel(level, rowOf(sources[1]), rowOf(sources[0]));
    } else {
      this.checkLevel(level, rowOf(sources[0]), rowOf(target));
    }
  }

  private parse(children: readonly Node[]): Level {
    const mapping = children.find(c => c.get() instanceof Expressions.CorrespondingBodyMapping);
    const except = children.findIndex(c => c instanceof TokenNode && c.concatTokens().toUpperCase() === "EXCEPT");
    const names = except < 0 ? [] : children.slice(except + 1);
    return {
      rules: mapping instanceof ExpressionNode ? this.parseRules(mapping.getChildren()) : [],
      except: names.filter(c => c.get() instanceof Expressions.Field),
      all: names.find(c => c.concatTokens() === "*"),
    };
  }

  private parseRules(children: readonly Node[]): Rule[] {
    const rules: Rule[] = [];
    for (let i = 0; i < children.length; i++) {
      const child = children[i];
      if (child instanceof TokenNode && child.concatTokens() === "(") {
        const end = children.findIndex((c, index) => index > i && c instanceof TokenNode && c.concatTokens() === ")");
        const inner = children.slice(i + 1, end);
        rules.push({...this.parseRules(inner)[0], nested: this.parse(inner)});
        i = end;
      } else if (child.get() instanceof Expressions.ComponentName) {
        rules.push({target: child});
      } else if (child instanceof ExpressionNode && child.get() instanceof Expressions.ComponentChain) {
        rules[rules.length - 1].source = child;
      }
    }
    return rules;
  }

  /** returns true if an issue is reported */
  private checkLevel(level: Level, source: AbstractType | undefined, target: AbstractType | undefined): boolean {
    const used = new Set<string>();
    for (const rule of level.rules) {
      if (this.checkTarget(rule.target, target, used)
          || this.checkRule(rule, source, target)) {
        return true;
      }
    }

    if (level.all !== undefined && isKnown(target) && !(target instanceof StructureType)) {
      return this.report(level.all, "EXCEPT is only possible when the target is structured");
    }
    return level.except.some(name => this.checkTarget(name, target, used, true));
  }

  private checkTarget(node: Node, row: AbstractType | undefined, used: Set<string>, except = false): boolean {
    const name = node.concatTokens();
    if (used.has(name.toUpperCase())) {
      return this.report(node, `the component "${name}" is specified more than once`);
    }
    used.add(name.toUpperCase());

    // "EXCEPT table_line" is expected to be possible for structured rows
    if (isKnown(row) === false
        || (row instanceof StructureType && (row.getComponentByName(name) !== undefined || (except && isTableLine(node))))) {
      return false;
    }
    return this.report(node, `component "${name}" not found in the target`);
  }

  private checkRule(rule: Rule, source: AbstractType | undefined, target: AbstractType | undefined): boolean {
    if (rule.source === undefined) {
      return false;
    }

    const found = this.sourceType(rule.source, source);
    if (found === "reported") {
      return true;
    } else if (rule.nested === undefined) {
      return false;
    }

    const component = target instanceof StructureType ? target.getComponentByName(rule.target.concatTokens()) : undefined;
    for (const [node, type] of [[rule.target, component], [rule.source, found]] as const) {
      if (isKnown(type) && !(type instanceof StructureType) && !(type instanceof TableType)) {
        return this.report(node, `"${node.concatTokens()}" is not a structure or an internal table`);
      }
    }
    return this.checkLevel(rule.nested, rowOf(found), rowOf(component));
  }

  /** the type of the right side of a rule, "s1", "s-a" or "s1+1(2)", undefined if not known */
  private sourceType(chain: ExpressionNode, row: AbstractType | undefined): AbstractType | "reported" | undefined {
    const name = `component "${chain.concatTokens()}" not found in the source`;
    const children = chain.getChildren();

    if (children.length === 1 && isTableLine(chain) && isKnown(row) && row?.isGeneric() === false) {
      return row;
    }

    let type = row;
    for (let i = 0; i < children.length; i++) {
      const child = children[i];
      if (child.get() instanceof Expressions.FieldOffset || child.get() instanceof Expressions.FieldLength) {
        // the length does not matter here
        return isKnown(type) ? new CharacterType(1) : undefined;
      } else if (child.get() instanceof Expressions.ComponentName) {
        const dashed = ComponentName.findDashed(type, children, i);
        if (dashed) {
          type = dashed.type;
          i = dashed.last;
          continue;
        } else if (isKnown(type) === false) {
          type = undefined;
          continue;
        }
        type = type instanceof StructureType ? type.getComponentByName(child.concatTokens()) : undefined;
        if (type === undefined) {
          this.report(chain, name);
          return "reported";
        }
      } else if (child.concatTokens() !== "-") {
        // only components of the row itself, no "ref->a", "tab[ 1 ]" and "tab[]"
        this.report(chain, name);
        return "reported";
      }
    }
    return type;
  }

  private report(node: Node, message: string): true {
    this.input.issues.push(syntaxIssue(this.input, node.getFirstToken(), "CORRESPONDING, " + message));
    return true;
  }
}

/** a mapping rule can combine a structure with an internal table, the names are always those of the row */
function rowOf(type: AbstractType | undefined): AbstractType | undefined {
  return type instanceof TableType ? type.getRowType() : type;
}

function isTableLine(node: Node): boolean {
  return node.concatTokens().toUpperCase() === "TABLE_LINE";
}

function isKnown(type: AbstractType | undefined): boolean {
  return type !== undefined && !(type instanceof VoidType) && !(type instanceof UnknownType);
}
