import {Issue} from "../issue";
import {BasicRuleConfig} from "./_basic_rule_config";
import {IRegistry} from "../_iregistry";
import {IRule, IRuleMetadata, RuleTag} from "./_irule";
import {IObject} from "../objects/_iobject";
import {SyntaxLogic} from "../abap/5_syntax/syntax";
import {ABAPObject} from "../objects/_abap_object";
import {ScopeType} from "../abap/5_syntax/_scope_type";
import {IdentifierMeta, TypedIdentifier} from "../abap/types/_typed_identifier";
import {Interface} from "../objects";
import {ISpaghettiScopeNode} from "../abap/5_syntax/_spaghetti_scope";
import {ReferenceType, IReference} from "../abap/5_syntax/_reference";
import {VoidType, UnknownType} from "../abap/types/basic";
import {Position} from "../position";
import {Unknown} from "../abap/2_statements/statements/_statement";
import {Assign, GetReference} from "../abap/2_statements/statements";
import {Compare} from "../abap/2_statements/expressions";
import {StatementNode} from "../abap/nodes";
import {ObjectAnalysis, Procedure} from "./_procedure_analysis";
import {UnassignedPaths} from "./_unassigned_paths";

export class ClearExportingParametersConf extends BasicRuleConfig {
  /** Skip specific parameter names, case insensitive
   * @uniqueItems true
   */
  public skipNames?: string[] = [];
  /** Also report parameters that are assigned, but not on every path to the end of the procedure or to a RETURN */
  public allPaths?: boolean = false;
}

export class ClearExportingParameters implements IRule {
  private conf = new ClearExportingParametersConf();
  private reg: IRegistry;
  /** only with the option allPaths */
  private analysis: ObjectAnalysis | undefined = undefined;

  public getMetadata(): IRuleMetadata {
    return {
      key: "clear_exporting_parameters",
      title: "Clear EXPORTING parameters",
      shortDescription: `Checks that EXPORTING parameters passed by reference are cleared or assigned before they are read`,
      extendedInformation: `An EXPORTING parameter passed by reference behaves like a CHANGING parameter: it is not
initialized when the method is called, so it can still contain a value supplied by the caller. Clear or overwrite it
before reading it, so a leftover value is not accidentally used.

https://github.com/SAP/styleguides/blob/main/clean-abap/CleanABAP.md#clear-or-overwrite-exporting-reference-parameters

https://help.sap.com/doc/abapdocu_latest_index_htm/latest/en-US/abenref_transf_output_param_guidl.html

Note: EXPORTING parameters passed by VALUE are always initialized and are therefore not reported.
Reading and writing the parameter in the same statement (e.g. "ev_result = ev_result + 1") is reported,
as the source is evaluated before the parameter is assigned.
Objects containing parser or syntax errors are not reported.
"IS SUPPLIED"/"IS REQUESTED" checks are not considered reads, and "GET REFERENCE OF" plus
"ASSIGN ... TO <fs>" are considered writes, as the value can be written via the reference.

Class and interface method implementations and function modules are checked.

With the option allPaths, a parameter that is assigned on some paths only is reported too, at the first RETURN, CHECK, EXIT or end
of the procedure that is reached without clearing or assigning it, as the caller then gets back the old value of the variable.
- Every statement that writes to the parameter, or to a part of it, counts as an assignment, also if it might find nothing,
eg. "SELECT SINGLE" and "READ TABLE"
- The body of a loop might not be run, and a CATCH block is reached from every statement of the TRY block that can raise an exception
- Paths that end with an exception, and paths where the parameter "IS NOT SUPPLIED", are not reported. A call of
a method that always raises an exception is not recognized as such an end
- Parameters that are never assigned are not reported
- Objects with macros, and procedures with dynamic parts, includes, test seams, enhancements or native SQL are skipped`,
      tags: [RuleTag.Styleguide],
      badExample: `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo EXPORTING ev_result TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
    ev_result = ev_result + 1.
  ENDMETHOD.
ENDCLASS.`,
      goodExample: `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo EXPORTING ev_result TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
    CLEAR ev_result.
    ev_result = ev_result + 1.
  ENDMETHOD.
ENDCLASS.`,
    };
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: ClearExportingParametersConf) {
    this.conf = conf;
    if (this.conf.skipNames === undefined) {
      this.conf.skipNames = [];
    }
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

    this.analysis = this.conf.allPaths === true ? ObjectAnalysis.run(this.reg, obj) : undefined;

    const issues: Issue[] = [];
    this.traverse(syntax.spaghetti.getTop(), obj, issues);
    return issues;
  }

  private traverse(node: ISpaghettiScopeNode, obj: ABAPObject, issues: Issue[]): void {
    if (node.getIdentifier().stype === ScopeType.Method
        || node.getIdentifier().stype === ScopeType.FunctionModule) {
      this.checkProcedure(node, obj, issues);
    }
    for (const child of node.getChildren()) {
      this.traverse(child, obj, issues);
    }
  }

  private checkProcedure(node: ISpaghettiScopeNode, obj: ABAPObject, issues: Issue[]): void {
    const references = this.collectReferences(node);
    const parameters = this.findExportingByReference(node, references);
    if (parameters.length === 0) {
      return;
    }

    const procedure = this.findProcedure(node);
    for (const parameter of parameters) {
      const issue = this.checkParameter(parameter, references, obj)
        ?? this.checkPaths(parameter, references, procedure);
      if (issue !== undefined) {
        issues.push(issue);
      }
    }
  }

  private findExportingByReference(node: ISpaghettiScopeNode, references: IReference[]): TypedIdentifier[] {
    const ret: TypedIdentifier[] = [];
    const candidates = new Set<TypedIdentifier>(Object.values(node.getData().vars));
    for (const reference of references) {
      if (reference.resolved instanceof TypedIdentifier) {
        candidates.add(reference.resolved);
      }
    }

    for (const parameter of candidates) {
      const meta = parameter.getMeta();
      const exporting = meta.includes(IdentifierMeta.MethodExporting)
        || meta.includes(IdentifierMeta.FunctionModuleExporting);
      if (exporting === false
          || meta.includes(IdentifierMeta.PassByValue) === true) {
        continue;
      } else if (this.conf.skipNames?.some(s => s.toUpperCase() === parameter.getName().toUpperCase())) {
        continue;
      }
      const type = parameter.getType();
      if (type instanceof VoidType || type instanceof UnknownType) {
        continue; // e.g. RAP magic parameters, or unresolved types
      }
      ret.push(parameter);
    }
    return ret;
  }

  private collectReferences(node: ISpaghettiScopeNode): IReference[] {
    // procedures do not nest, so all descendant scopes (FOR, LET, ...) belong to this procedure
    const ret: IReference[] = [...node.getData().references];
    for (const child of node.getChildren()) {
      ret.push(...this.collectReferences(child));
    }
    return ret;
  }

  private checkParameter(parameter: TypedIdentifier, references: IReference[], obj: ABAPObject): Issue | undefined {
    let firstRead: IReference | undefined = undefined;
    let earliestWrite: IReference | undefined = undefined;

    for (const reference of references) {
      if (this.refersTo(reference, parameter) === false) {
        continue;
      }
      const pos = reference.position.getStart();
      if (reference.referenceType === ReferenceType.DataReadReference) {
        if (this.isSuppliedOrRequested(reference, obj)) {
          continue; // "IS SUPPLIED" / "IS REQUESTED" does not read the value
        }
        if (this.isReferenceOrAssign(reference, obj)) {
          // "GET REFERENCE OF" and "ASSIGN ... TO <fs>" may be used for writing the value
          if (earliestWrite === undefined || pos.isBefore(earliestWrite.position.getStart())) {
            earliestWrite = reference;
          }
          continue;
        }
        if (firstRead === undefined || pos.isBefore(firstRead.position.getStart())) {
          firstRead = reference;
        }
      } else if (reference.referenceType === ReferenceType.DataWriteReference) {
        if (earliestWrite === undefined || pos.isBefore(earliestWrite.position.getStart())) {
          earliestWrite = reference;
        }
      }
    }

    if (firstRead === undefined) {
      return undefined; // never read, no hazard
    }

    // the parameter is safe only if it is written in a statement strictly before the first read
    const readStatement = this.statementStart(firstRead, obj);
    const writeStatement = earliestWrite === undefined ? undefined : this.statementStart(earliestWrite, obj);
    if (writeStatement !== undefined && readStatement !== undefined && writeStatement.isBefore(readStatement)) {
      return undefined;
    }

    const message = `EXPORTING parameter "${parameter.getName().toLowerCase()}" read before it is cleared or assigned`;
    return Issue.atIdentifier(firstRead.position, message, this.getMetadata().key, this.conf.severity);
  }

  private refersTo(reference: IReference, parameter: TypedIdentifier): boolean {
    return reference.resolved !== undefined
      && parameter.equals(reference.resolved)
      && parameter.getName().toUpperCase() === reference.resolved.getName().toUpperCase();
  }

  /** undefined without the option allPaths, or if the procedure cannot be analyzed */
  private findProcedure(node: ISpaghettiScopeNode): Procedure | undefined {
    const identifier = node.getIdentifier();
    return this.analysis?.procedures.find(p => p.supported
      && p.file.getFilename() === identifier.filename
      && p.getStart().equals(identifier.start));
  }

  private checkPaths(parameter: TypedIdentifier, references: IReference[], procedure: Procedure | undefined): Issue | undefined {
    if (procedure === undefined) {
      return undefined;
    }

    const assigning = new Set<StatementNode>();
    for (const reference of references) {
      const statement = this.refersTo(reference, parameter)
        ? procedure.statementOf(reference.position.getToken()) : undefined;
      if (statement === undefined) {
        continue;
      }
      const type = statement.get();
      if (reference.referenceType === ReferenceType.DataWriteReference) {
        const tokens = procedure.tokensOf(statement);
        const index = tokens.findIndex(t => t.getStart().equals(reference.position.getStart()));
        if (tokens[index + 1]?.getStr() !== "->") { // "ref->attribute = 1" does not change the reference
          assigning.add(statement);
        }
      } else if (reference.referenceType === ReferenceType.DataReadReference
          && (type instanceof GetReference || type instanceof Assign)) {
        assigning.add(statement);
      }
    }
    if (assigning.size === 0) {
      return undefined;
    }

    const name = parameter.getName();
    const found = new UnassignedPaths(procedure, name, assigning).find();
    if (found === undefined) {
      return undefined;
    }
    const message = `EXPORTING parameter "${name.toLowerCase()}" is not cleared or assigned on every path to this statement`;
    return Issue.atStatement(procedure.file, found, message, this.getMetadata().key, this.conf.severity);
  }

  private isReferenceOrAssign(reference: IReference, obj: ABAPObject): boolean {
    const file = obj.getABAPFileByName(reference.position.getFilename());
    const pos = reference.position.getStart();
    for (const statement of file?.getStatements() || []) {
      const start = statement.getStart();
      const end = statement.getEnd();
      if (pos.equals(start) === false && (pos.isAfter(start) === false || pos.isBefore(end) === false)) {
        continue;
      }
      const type = statement.get();
      return type instanceof GetReference || type instanceof Assign;
    }
    return false;
  }

  private isSuppliedOrRequested(reference: IReference, obj: ABAPObject): boolean {
    const file = obj.getABAPFileByName(reference.position.getFilename());
    const pos = reference.position.getStart();
    for (const statement of file?.getStatements() || []) {
      const start = statement.getStart();
      const end = statement.getEnd();
      if (pos.equals(start) === false && (pos.isAfter(start) === false || pos.isBefore(end) === false)) {
        continue;
      }
      for (const compare of statement.findAllExpressionsRecursive(Compare)) {
        const upper = compare.concatTokens().toUpperCase();
        if (upper.includes(" IS SUPPLIED") === false
            && upper.includes(" IS REQUESTED") === false
            && upper.includes(" IS NOT SUPPLIED") === false
            && upper.includes(" IS NOT REQUESTED") === false) {
          continue;
        }
        const cStart = compare.getFirstToken().getStart();
        const cEnd = compare.getLastToken().getEnd();
        if ((pos.equals(cStart) || pos.isAfter(cStart)) && pos.isBefore(cEnd)) {
          return true;
        }
      }
    }
    return false;
  }

  private statementStart(reference: IReference, obj: ABAPObject): Position | undefined {
    const file = obj.getABAPFileByName(reference.position.getFilename());
    for (const statement of file?.getStatements() || []) {
      const pos = reference.position.getStart();
      const start = statement.getStart();
      const end = statement.getEnd();
      if (pos.equals(start) || (pos.isAfter(start) && pos.isBefore(end))) {
        return start;
      }
    }
    return undefined;
  }
}
