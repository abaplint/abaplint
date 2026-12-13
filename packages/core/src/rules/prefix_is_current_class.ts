import {Issue} from "../issue";
import {ABAPRule} from "./_abap_rule";
import * as Structures from "../abap/3_structures/structures";
import * as Statements from "../abap/2_statements/statements";
import {BasicRuleConfig} from "./_basic_rule_config";
import {ClassName, MethodCall, MethodSource, InterfaceName, TypeName, MethodName, MethodParamName, DefinitionName, InlineData, TargetField} from "../abap/2_statements/expressions";
import {Position} from "../position";
import {EditHelper} from "../edit_helper";
import {RuleTag} from "./_irule";
import {ABAPFile} from "../abap/abap_file";
import {StatementNode, StructureNode} from "../abap/nodes";
import {Comment} from "../abap/1_lexer/tokens/comment";

export class PrefixIsCurrentClassConf extends BasicRuleConfig {
  /**
   * Checks usages of self references with 'me' when calling instance methods
   */
  public omitMeInstanceCalls: boolean = true;
  /** Allow the current class prefix on static method calls inside instance methods */
  public keepStaticCallsInInstanceMethods: boolean = false;
}

export class PrefixIsCurrentClass extends ABAPRule {
  private conf = new PrefixIsCurrentClassConf();

  public getMetadata() {
    return {
      key: "prefix_is_current_class",
      title: "Prefix is current class",
      shortDescription: `Reports errors if the current class or interface references itself with "current_class=>"`,
      // eslint-disable-next-line max-len
      extendedInformation: `https://github.com/SAP/styleguides/blob/main/clean-abap/CleanABAP.md#omit-the-self-reference-me-when-calling-an-instance-attribute-or-method`,
      tags: [RuleTag.Styleguide, RuleTag.Quickfix, RuleTag.SingleFile],
      badExample: `METHOD run.
  zcl_current=>helper( ).
  me->do_work( ).
ENDMETHOD.`,
      goodExample: `METHOD run.
  helper( ).
  do_work( ).
ENDMETHOD.`,
    };
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: PrefixIsCurrentClassConf) {
    this.conf = conf;
  }

  public runParsed(file: ABAPFile) {
    return this.checkClasses(file).concat(this.checkInterfaces(file));
  }

  private checkInterfaces(file: ABAPFile): Issue[] {
    const struc = file.getStructure();
    if (struc === undefined) {
      return [];
    }

    const issues: Issue[] = [];

    for (const s of struc.findDirectStructures(Structures.Interface)) {
      const name = s.findFirstExpression(InterfaceName)?.getFirstToken().getStr().toUpperCase();
      if (name === undefined) {
        continue;
      }
      const staticAccess = name + "=>";

      for (const e of s.findAllExpressions(TypeName)) {
        const concat = e.concatTokens().toUpperCase();
        if (concat.startsWith(staticAccess)) {
          const stat = e.findDirectTokenByText("=>");
          if (stat === undefined) {
            continue;
          }
          const start = new Position(stat.getRow(), stat.getCol() - name.length);
          const end = new Position(stat.getRow(), stat.getCol() + 2);
          const fix = EditHelper.deleteRange(file, start, end);
          issues.push(Issue.atToken(
            file,
            e.getFirstToken(),
            "Reference to current interface can be omitted",
            this.getMetadata().key,
            this.conf.severity,
            fix));
        }
      }

    }

    return issues;
  }

  private checkClasses(file: ABAPFile): Issue[] {
    const struc = file.getStructure();
    if (struc === undefined) {
      return [];
    }

    const issues: Issue[] = [];
    const classStructures = struc.findDirectStructures(Structures.ClassImplementation);
    classStructures.push(...struc.findDirectStructures(Structures.ClassDefinition));
    const meAccess = "ME->";

    for (const c of classStructures) {
      const className = c.findFirstExpression(ClassName)!.getFirstToken().getStr().toUpperCase();
      const staticAccess = className + "=>";
      const contexts = this.buildMethodContexts(struc, c, className);

      for (const s of c.findAllStatementNodes()) {
        const concat = s.concatTokensWithoutStringsAndComments().toUpperCase();
        if (concat.includes(staticAccess)) {
          // when the referenced member is shadowed by a method parameter or local
          // declaration, the class prefix is required and cannot be omitted, see issues #3755 and #3707
          const context = contexts.get(s);
          const keepCalls = this.conf.keepStaticCallsInInstanceMethods === true && context?.instance === true;
          const ref = this.findStaticReferences(s, className, keepCalls).find(
            r => r.member === undefined || context?.names.has(r.member) !== true);
          if (ref) {
            const tokenPos = ref.pos;
            const end = new Position(tokenPos.getRow(), tokenPos.getCol() + className.length + 2);
            const fix = EditHelper.deleteRange(file, tokenPos, end);
            issues.push(Issue.atRange(
              file,
              tokenPos, end,
              "Reference to current class can be omitted: \"" + staticAccess + "\"",
              this.getMetadata().key,
              this.conf.severity,
              fix));
          }
        } else if (this.conf.omitMeInstanceCalls === true
            && concat.includes(meAccess)
            && s.findFirstExpression(MethodCall)) {
          const tokenPos = this.findMeMethodCall(s);
          if (tokenPos) {
            const end = new Position(tokenPos.getRow(), tokenPos.getCol() + 4);
            const fix = EditHelper.deleteRange(file, tokenPos, end);
            issues.push(Issue.atRange(
              file,
              tokenPos, end,
              "Omit 'me->' in instance calls",
              this.getMetadata().key, this.conf.severity, fix));
          }
        }
      }
    }
    return issues;
  }

  /** finds "me->method( )", position is the start of "me", "me->attribute" is not a method call */
  private findMeMethodCall(s: StatementNode): Position | undefined {
    const tokens = s.getTokens();
    for (const call of s.findAllExpressionsRecursive(MethodCall)) {
      const start = call.getFirstToken().getStart();
      const index = tokens.findIndex(t => t.getStart().equals(start));
      if (index >= 2
          && tokens[index - 1].getStr() === "->"
          && tokens[index - 2].getStr().toUpperCase() === "ME") {
        return tokens[index - 2].getStart();
      }
    }
    return undefined;
  }

  /** finds "className=>member" references in the statement, position is the start of the class name */
  private findStaticReferences(s: StatementNode, className: string, keepCalls: boolean): {pos: Position, member: string | undefined}[] {
    const refs: {pos: Position, member: string | undefined}[] = [];
    const tokens = s.getTokens().filter(t => !(t instanceof Comment));
    const calls = keepCalls ? s.findAllExpressionsRecursive(MethodCall).map(c => c.getFirstToken()) : [];
    if (keepCalls && s.get() instanceof Statements.Call) {
      const source = s.findDirectExpression(MethodSource);
      if (source) {
        calls.push(source.getLastToken());
      }
    }
    for (let i = 0; i < tokens.length - 1; i++) {
      if (tokens[i].getStr().toUpperCase() === className
          && tokens[i + 1].getStr() === "=>"
          && !calls.includes(tokens[i + 2])) {
        refs.push({
          pos: tokens[i].getStart(),
          member: tokens[i + 2]?.getStr().toUpperCase(),
        });
      }
    }
    return refs;
  }

  /** Track the caller and the parameters and locals that shadow class members. */
  private buildMethodContexts(struc: StructureNode, impl: StructureNode, className: string) {
    const map = new Map<StatementNode, {names: Set<string>, instance: boolean}>();
    if (!(impl.get() instanceof Structures.ClassImplementation)) {
      return map;
    }

    const definition = struc.findDirectStructures(Structures.ClassDefinition).find(
      d => d.findFirstExpression(ClassName)?.getFirstToken().getStr().toUpperCase() === className);

    for (const method of impl.findAllStructuresRecursive(Structures.Method)) {
      const names = new Set<string>();
      let instance = false;

      const methodName = method.findFirstStatement(Statements.MethodImplementation)
        ?.findFirstExpression(MethodName)?.concatTokens().toUpperCase();
      if (definition !== undefined && methodName !== undefined) {
        for (const def of definition.findAllStatements(Statements.MethodDef)) {
          if (def.findFirstExpression(MethodName)?.concatTokens().toUpperCase() === methodName) {
            instance = def.getFirstToken().getStr().toUpperCase() === "METHODS";
            for (const param of def.findAllExpressions(MethodParamName)) {
              names.add(param.concatTokens().toUpperCase());
            }
            break;
          }
        }
      }

      for (const d of method.findAllExpressions(DefinitionName)) {
        names.add(d.concatTokens().toUpperCase());
      }
      for (const inline of method.findAllExpressions(InlineData)) {
        const field = inline.findFirstExpression(TargetField);
        if (field) {
          names.add(field.concatTokens().toUpperCase());
        }
      }

      if (names.size === 0 && !(instance && this.conf.keepStaticCallsInInstanceMethods)) {
        continue;
      }
      const context = {names, instance};
      for (const statement of method.findAllStatementNodes()) {
        map.set(statement, context);
      }
    }
    return map;
  }
}
