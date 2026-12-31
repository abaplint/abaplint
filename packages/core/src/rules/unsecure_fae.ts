import * as Expressions from "../abap/2_statements/expressions";
import * as Statements from "../abap/2_statements/statements";
import * as Structures from "../abap/3_structures/structures";
import {Issue} from "../issue";
import {BasicRuleConfig} from "./_basic_rule_config";
import {IRegistry} from "../_iregistry";
import {IRule, IRuleMetadata, RuleTag} from "./_irule";
import {IObject} from "../objects/_iobject";
import {ABAPObject} from "../objects/_abap_object";
import {SyntaxLogic} from "../abap/5_syntax/syntax";
import {ExpressionNode, StatementNode, StructureNode} from "../abap/nodes";
import {ABAPFile} from "../abap/abap_file";
import {ISpaghettiScope} from "../abap/5_syntax/_spaghetti_scope";
import {ScopeType} from "../abap/5_syntax/_scope_type";
import {Position} from "../position";
import {condImpliesNotInitial, negationImpliesNotInitial} from "./_initial_condition";
import {structurePath} from "./_structure_path";
import {isLoopStructure} from "../abap/5_syntax/_loop_structures";

export class UnsecureFAEConf extends BasicRuleConfig {
}

const PROCEDURES = [Structures.Method, Structures.Form, Structures.FunctionModule];
const CALLS = [Statements.Call, Statements.CallFunction, Statements.Perform, Statements.Submit,
  Statements.RaiseEvent, Statements.CallTransaction];

export class UnsecureFAE implements IRule {
  private reg: IRegistry;
  private conf = new UnsecureFAEConf();

  public getMetadata(): IRuleMetadata {
    return {
      key: "unsecure_fae",
      title: "Unsecure FAE",
      shortDescription: `Checks for FOR ALL ENTRIES with a driver table that may be empty`,
      extendedInformation: `Issues from rule check_syntax must be fixed before this rule takes effect

If the driver table of FOR ALL ENTRIES is empty, the WHERE conditions referring to it are ignored and the
SELECT reads every row. There are two remedies, and they are different queries:
* guard the SELECT with "IF itab IS NOT INITIAL", when an empty driver table means that no row is wanted
* select without FOR ALL ENTRIES, or handle the empty case explicitly, when an empty driver table means that
  every row is wanted, for example for a count, an existence check or a filter where nothing selected means all

The driver table of FOR ALL ENTRIES is considered checked, and no issue is reported, if
* the SELECT is in the IF or ELSEIF branch of a condition "itab IS NOT INITIAL", "NOT itab IS INITIAL"
  or "lines( itab ) > 0", also combined with AND, or
* "IF itab IS INITIAL. RETURN. ENDIF." or "CHECK itab IS NOT INITIAL." precedes the SELECT in the same method,
  form or function module, at the same or an outer block level, not inside a loop,

and the driver table is not changed between the check and the SELECT, or in a loop around the SELECT inside the
checked region. If the driver table is not a local variable or parameter, a method, function or form call in
between also invalidates the check.`,
      tags: [RuleTag.Experimental, RuleTag.Performance],
      badExample: `SELECT * FROM t000 FOR ALL ENTRIES IN @lt_list
  WHERE mandt = @lt_list-table_line INTO TABLE @DATA(lt_t000).`,
      goodExample: `" no row is wanted for an empty driver table
IF lt_list IS NOT INITIAL.
  SELECT * FROM t000 FOR ALL ENTRIES IN @lt_list
    WHERE mandt = @lt_list-table_line INTO TABLE @DATA(lt_t000).
ENDIF.

" every row is wanted for an empty driver table
IF lt_filter IS INITIAL.
  SELECT * FROM t000 INTO TABLE @DATA(lt_all).
ELSE.
  SELECT * FROM t000 FOR ALL ENTRIES IN @lt_filter
    WHERE mandt = @lt_filter-table_line INTO TABLE @lt_all.
ENDIF.`,
    };
  }

  public getConfig() {
    return this.conf;
  }

  public initialize(reg: IRegistry) {
    this.reg = reg;
    return this;
  }

  public setConfig(conf: UnsecureFAEConf) {
    this.conf = conf;
  }

  public run(obj: IObject): Issue[] {
    const issues: Issue[] = [];
    if (!(obj instanceof ABAPObject)) {
      return issues;
    }

    const syntaxResult = new SyntaxLogic(this.reg, obj).run();
    if (syntaxResult.issues.length > 0) {
      return issues;
    }

    for (const f of obj.getABAPFiles()) {
      const structure = f.getStructure();
      if (structure === undefined) {
        continue;
      }
      for (const statement of structure.findAllStatementNodes()) {
        for (const e of statement.findAllExpressions(Expressions.SQLForAllEntries)) {
          if (this.isChecked(f, structure, statement, e, syntaxResult.spaghetti)) {
            continue;
          }
          const token = e.getFirstToken();
          const message = "Unsecure FAE, an empty driver table selects every row";
          issues.push(Issue.atToken(f, token, message, this.getMetadata().key, this.getConfig().severity));
        }
      }
    }

    return issues;
  }

////////////////

  private isChecked(file: ABAPFile, root: StructureNode, statement: StatementNode, fae: ExpressionNode,
                    spaghetti: ISpaghettiScope): boolean {
    const source = fae.findDirectExpression(Expressions.SQLSource);
    const name = source?.concatTokens().replace(/^@/, "").replace(/\s/g, "").toUpperCase();
    if (name === undefined || /^[\w/<>~]+((->|=>)[\w/~]+)?$/.test(name) === false) {
      return false;
    }
    const path = structurePath(root, statement);
    if (path === undefined) {
      return false;
    }
    const local = this.isLocal(file, name, statement.getStart(), spaghetti);

    for (let i = path.length - 1; i >= 0; i--) {
      const node = path[i];
      const type = node.get();
      if (PROCEDURES.some(p => type instanceof p)) {
        break;
      }
      const child = path[i + 1] ?? statement;
      const inner = path.slice(i + 1);

      // IF itab IS NOT INITIAL. SELECT ... ENDIF.
      if ((type instanceof Structures.If || type instanceof Structures.ElseIf) && child.get() instanceof Structures.Body) {
        const header = node.findDirectStatement(type instanceof Structures.If ? Statements.If : Statements.ElseIf);
        const cond = header?.findDirectExpression(Expressions.Cond);
        if (header && cond && condImpliesNotInitial(cond, name)
            && this.unchanged(file, inner, statement, header.getEnd(), name, local)) {
          return true;
        }
      }

      // IF itab IS INITIAL. RETURN. ENDIF. or CHECK itab IS NOT INITIAL. before the SELECT
      const outer = path.slice(0, i + 1);
      if (type instanceof Structures.Body
          && outer.some(n => PROCEDURES.some(p => n.get() instanceof p))
          && outer.some(n => isLoopStructure(n.get())) === false) {
        for (const sibling of node.getChildren()) {
          if (sibling === child) {
            break;
          }
          const content = sibling instanceof StructureNode && sibling.get() instanceof Structures.Normal
            ? sibling.getFirstChild() : sibling;
          if ((content instanceof StructureNode || content instanceof StatementNode)
              && this.leavesIfInitial(content, name)
              && this.unchanged(file, inner, statement, sibling.getLastToken().getEnd(), name, local)) {
            return true;
          }
        }
      }
    }
    return false;
  }

  /** local variable or parameter of the procedure, calls cannot change it */
  private isLocal(file: ABAPFile, name: string, position: Position, spaghetti: ISpaghettiScope): boolean {
    if (name.includes("->") || name.includes("=>") || name.startsWith("<")) {
      return false;
    }
    let scope = spaghetti.lookupPosition(position, file.getFilename());
    while (scope?.getIdentifier().stype === ScopeType.OpenSQL) {
      scope = scope.getParent();
    }
    const stype = scope?.getIdentifier().stype;
    if (stype !== ScopeType.Method && stype !== ScopeType.Form && stype !== ScopeType.FunctionModule) {
      return false;
    }
    return scope?.getData().vars[name] !== undefined;
  }

  /** "IF itab IS INITIAL. RETURN. ENDIF." or "CHECK itab IS NOT INITIAL." */
  private leavesIfInitial(node: StructureNode | StatementNode, name: string): boolean {
    if (node instanceof StatementNode) {
      const cond = node.get() instanceof Statements.Check ? node.findDirectExpression(Expressions.Cond) : undefined;
      return cond !== undefined && condImpliesNotInitial(cond, name);
    }
    if (!(node.get() instanceof Structures.If)
        || node.findDirectStructure(Structures.Else) !== undefined
        || node.findDirectStructure(Structures.ElseIf) !== undefined) {
      return false;
    }
    const statements = node.findDirectStructure(Structures.Body)?.findAllStatementNodes() ?? [];
    if (statements.length !== 1 || !(statements[0].get() instanceof Statements.Return)) {
      return false;
    }
    const cond = node.findDirectStatement(Statements.If)?.findDirectExpression(Expressions.Cond);
    return cond !== undefined && negationImpliesNotInitial(cond, name);
  }

  /** the driver table is not changed after the check and before the SELECT, nor in a loop around the SELECT
   * inside the checked region */
  private unchanged(file: ABAPFile, inner: StructureNode[], statement: StatementNode, from: Position,
                    name: string, local: boolean): boolean {
    const loop = inner.find(n => isLoopStructure(n.get()));
    const to = loop === undefined ? statement.getStart() : loop.getLastToken().getEnd();
    for (const s of file.getStatements()) {
      if (s === statement || !s.getStart().isAfter(from) || !s.getStart().isBefore(to)) {
        continue;
      }
      if (this.writes(s, name) || (local === false && this.calls(s))) {
        return false;
      }
    }
    return true;
  }

  private writes(statement: StatementNode, name: string): boolean {
    for (const target of [...statement.findAllExpressions(Expressions.Target),
      ...statement.findAllExpressions(Expressions.FSTarget)]) {
      const text = target.concatTokens().replace(/\s/g, "").toUpperCase();
      if (text === name || (text.startsWith(name) && /^[^\w/]/.test(text.substring(name.length)))) {
        return true;
      }
    }
    return false;
  }

  private calls(statement: StatementNode): boolean {
    const type = statement.get();
    return CALLS.some(c => type instanceof c)
      || statement.findFirstExpression(Expressions.MethodCall) !== undefined
      || statement.findFirstExpression(Expressions.MethodSource) !== undefined;
  }

}
