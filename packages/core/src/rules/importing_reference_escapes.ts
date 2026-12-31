import * as Statements from "../abap/2_statements/statements";
import * as Expressions from "../abap/2_statements/expressions";
import {Issue} from "../issue";
import {BasicRuleConfig} from "./_basic_rule_config";
import {IRegistry} from "../_iregistry";
import {IRule, IRuleMetadata} from "./_irule";
import {IObject} from "../objects/_iobject";
import {SyntaxLogic} from "../abap/5_syntax/syntax";
import {ABAPObject} from "../objects/_abap_object";
import {ScopeType} from "../abap/5_syntax/_scope_type";
import {IdentifierMeta} from "../abap/types/_typed_identifier";
import {Interface} from "../objects";
import {ISpaghettiScopeNode} from "../abap/5_syntax/_spaghetti_scope";
import {Unknown} from "../abap/2_statements/statements/_statement";
import {ExpressionNode, StatementNode} from "../abap/nodes";
import {ABAPFile} from "../abap/abap_file";

export class ImportingReferenceEscapesConf extends BasicRuleConfig {
}

export class ImportingReferenceEscapes implements IRule {
  private conf = new ImportingReferenceEscapesConf();
  private reg: IRegistry;

  public getMetadata(): IRuleMetadata {
    return {
      key: "importing_reference_escapes",
      title: "Reference to an IMPORTING parameter leaves the method",
      shortDescription: `Checks for a data reference to an IMPORTING parameter passed by reference that is handed out of the method`,
      extendedInformation: `An IMPORTING parameter passed by reference is write-protected inside the method, and a data
reference taken from it keeps that protection wherever it goes. A caller that writes through the returned reference
gets a runtime error, eg. MOVE_TO_LIT_NOTALLOWED_NODATA, although its own variable is writable.

Reported: GET REFERENCE OF x INTO r and r = REF #( x ), where

* x is an IMPORTING parameter passed by reference, a component or table row of it, or a field symbol the method
assigned from one (ASSIGN, ASSIGN COMPONENT ... OF STRUCTURE, LOOP ... ASSIGNING, READ TABLE ... ASSIGNING)
* r is a RETURNING, EXPORTING or CHANGING parameter

Not reported: a reference kept in a local variable or an attribute, a source reached through a reference
(param->attr, param->*, param->(name)), and IMPORTING parameters passed by VALUE.

The rule cannot see whether a caller writes through the reference, a method that is only used for reading is
reported as well.

Objects containing parser or syntax errors are not reported.`,
      tags: [],
      badExample: `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS component_of
      IMPORTING node          TYPE any
                name          TYPE string
      RETURNING VALUE(result) TYPE REF TO data.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD component_of.
    ASSIGN COMPONENT name OF STRUCTURE node TO FIELD-SYMBOL(<component>).
    IF sy-subrc = 0.
      result = REF #( <component> ).
    ENDIF.
  ENDMETHOD.
ENDCLASS.`,
      goodExample: `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS component_of
      IMPORTING name          TYPE string
      CHANGING  node          TYPE any
      RETURNING VALUE(result) TYPE REF TO data.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD component_of.
    ASSIGN COMPONENT name OF STRUCTURE node TO FIELD-SYMBOL(<component>).
    IF sy-subrc = 0.
      result = REF #( <component> ).
    ENDIF.
  ENDMETHOD.
ENDCLASS.`,
    };
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: ImportingReferenceEscapesConf) {
    this.conf = conf;
  }

  public initialize(reg: IRegistry) {
    this.reg = reg;
    return this;
  }

  public run(obj: IObject): Issue[] {
    if (!(obj instanceof ABAPObject) || obj instanceof Interface) {
      return [];
    }

    for (const file of obj.getABAPFiles()) {
      for (const statement of file.getStatements()) {
        if (statement.get() instanceof Unknown) {
          return []; // contains parser errors
        }
      }
    }

    const syntax = new SyntaxLogic(this.reg, obj).run();
    if (syntax.issues.length > 0) {
      return []; // contains syntax errors
    }

    const issues: Issue[] = [];
    this.traverse(syntax.spaghetti.getTop(), obj, issues);
    return issues;
  }

  private traverse(node: ISpaghettiScopeNode, obj: ABAPObject, issues: Issue[]): void {
    if (node.getIdentifier().stype === ScopeType.Method) {
      this.checkMethod(node, obj, issues);
    }
    for (const child of node.getChildren()) {
      this.traverse(child, obj, issues);
    }
  }

  private checkMethod(node: ISpaghettiScopeNode, obj: ABAPObject, issues: Issue[]): void {
    const identifier = node.getIdentifier();
    const file = obj.getABAPFileByName(identifier.filename);
    if (file === undefined) {
      return;
    }

    // names in upper case: the IMPORTING parameters by reference, and the field symbols pointing into one of them
    const protectedNames = new Set<string>();
    // the names a reference can leave the method through
    const outbound = new Set<string>();
    for (const name in node.getData().vars) {
      const meta = node.getData().vars[name].getMeta();
      if (meta.includes(IdentifierMeta.MethodImporting) && meta.includes(IdentifierMeta.PassByValue) === false) {
        protectedNames.add(name.toUpperCase());
      } else if (meta.includes(IdentifierMeta.MethodReturning)
          || meta.includes(IdentifierMeta.MethodExporting)
          || meta.includes(IdentifierMeta.MethodChanging)) {
        outbound.add(name.toUpperCase());
      }
    }
    if (protectedNames.size === 0) {
      return;
    }

    for (const statement of file.getStatements()) {
      const start = statement.getStart();
      if (start.isBefore(identifier.start) || (identifier.end !== undefined && start.isAfter(identifier.end))) {
        continue;
      }
      const s = statement.get();

      if (s instanceof Statements.Assign) {
        const assignSource = statement.findDirectExpression(Expressions.AssignSource);
        const viaReference = assignSource?.getAllTokens().some(t => t.getStr() === "->" || t.getStr() === "=>" || t.getStr() === "->*");
        this.trackFieldSymbol(statement, viaReference ? undefined : assignSource?.findDirectExpression(Expressions.Source), protectedNames);
      } else if (s instanceof Statements.Loop) {
        const loopSource = statement.findDirectExpression(Expressions.LoopSource);
        this.trackFieldSymbol(statement, loopSource?.findDirectExpression(Expressions.SimpleSource2), protectedNames);
      } else if (s instanceof Statements.ReadTable) {
        this.trackFieldSymbol(statement, statement.findDirectExpression(Expressions.SimpleSource2), protectedNames);
      } else if (s instanceof Statements.GetReference) {
        this.checkReference(statement, statement.findDirectExpression(Expressions.Source),
                            statement.findDirectExpression(Expressions.Target), protectedNames, outbound, file, issues);
      } else if (s instanceof Statements.Move) {
        const source = statement.findDirectExpression(Expressions.Source);
        if (source?.getFirstToken().getStr().toUpperCase() === "REF"
            && source.findDirectExpression(Expressions.TypeNameOrInfer) !== undefined) {
          this.checkReference(statement, source.findDirectExpression(Expressions.Source),
                              statement.findDirectExpression(Expressions.Target), protectedNames, outbound, file, issues);
        }
      }
    }
  }

  /** a field symbol assigned from protected data is protected, assigned from anything else it is not */
  private trackFieldSymbol(statement: StatementNode, source: ExpressionNode | undefined, protectedNames: Set<string>): void {
    const target = statement.findFirstExpression(Expressions.FSTarget)?.findFirstExpression(Expressions.TargetFieldSymbol);
    if (target === undefined) {
      return;
    }
    const name = target.concatTokens().toUpperCase();
    const root = this.rootName(source);
    if (root !== undefined && protectedNames.has(root)) {
      protectedNames.add(name);
    } else {
      protectedNames.delete(name);
    }
  }

  private checkReference(statement: StatementNode, source: ExpressionNode | undefined, target: ExpressionNode | undefined,
                         protectedNames: Set<string>, outbound: Set<string>,
                         file: ABAPFile, issues: Issue[]): void {
    const root = this.rootName(source);
    if (root === undefined || protectedNames.has(root) === false || target === undefined) {
      return;
    }

    const leavesAs = this.leavesAs(target, outbound);
    if (leavesAs === undefined) {
      return;
    }

    const message = `Reference to IMPORTING parameter data leaves the method through parameter ${leavesAs}, ` +
      `it is write-protected for whoever receives it`;
    issues.push(Issue.atStatement(file, statement, message, this.getMetadata().key, this.conf.severity));
  }

  /** the parameter the reference leaves the method through, undefined if it does not */
  private leavesAs(target: ExpressionNode, outbound: Set<string>): string | undefined {
    const tokens = target.getAllTokens().map(t => t.getStr());
    if (tokens.some(t => t === "->" || t === "=>" || t === "->*")) {
      return undefined;
    }
    const first = tokens[0].toUpperCase();
    return outbound.has(first) ? first.toLowerCase() : undefined;
  }

  /** the name the operand starts with, in upper case; undefined if it is not a plain field chain or goes through a reference */
  private rootName(source: ExpressionNode | undefined): string | undefined {
    if (source === undefined) {
      return undefined;
    }
    const children = source.getChildren();
    if (children.length !== 1 || !(children[0] instanceof ExpressionNode) || !(children[0].get() instanceof Expressions.FieldChain)) {
      return undefined;
    }
    const chain = children[0];
    for (const token of chain.getAllTokens()) {
      const str = token.getStr();
      if (str === "->" || str === "=>" || str === "->*") {
        return undefined;
      }
    }
    const first = chain.getChildren()[0];
    if (!(first instanceof ExpressionNode)
        || !(first.get() instanceof Expressions.SourceField || first.get() instanceof Expressions.SourceFieldSymbol)) {
      return undefined;
    }
    return first.concatTokens().toUpperCase();
  }
}
