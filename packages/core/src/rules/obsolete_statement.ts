import * as Statements from "../abap/2_statements/statements";
import * as Expressions from "../abap/2_statements/expressions";
import {Issue} from "../issue";
import {ABAPRule} from "./_abap_rule";
import {ABAPFile} from "../abap/abap_file";
import {BasicRuleConfig} from "./_basic_rule_config";
import {Position} from "../position";
import {IRuleMetadata, RuleTag} from "./_irule";
import {LanguageVersion, Release, releaseAtLeast} from "../version";
import {EditHelper, IEdit} from "../edit_helper";
import {IStatement} from "../abap/2_statements/statements/_statement";
import {ExpressionNode, StatementNode} from "../abap/nodes";
import {SourceFieldSymbol} from "../abap/2_statements/expressions";
import {BuiltIn} from "../abap/5_syntax/_builtin";


export class ObsoleteStatementConf extends BasicRuleConfig {
  /** Check for REFRESH statement */
  public refresh: boolean = true;
  /** Check for COMPUTE statement */
  public compute: boolean = true;
  /** Check for ADD statement */
  public add: boolean = true;
  /** Check for SUBTRACT statement */
  public subtract: boolean = true;
  /** Check for MULTIPLY statement */
  public multiply: boolean = true;
  /** Check for DIVIDE statement */
  public divide: boolean = true;
  /** Check for MOVE statement */
  public move: boolean = true;
  /** Checks for usages of IS REQUESTED */
  public requested: boolean = true;
  /** Checks for usages of OCCURS */
  public occurs: boolean = true;
  /** Checks for SET EXTENDED CHECK */
  public setExtended: boolean = true;
  /** Checks for WITH HEADER LINE */
  public withHeaderLine: boolean = true;
  /** Checks for FIELD-SYMBOLS ... STRUCTURE */
  public fieldSymbolStructure: boolean = true;
  /** Checks for TYPE-POOLS */
  public typePools: boolean = true;
  /** Checks for addition LOAD */
  public load: boolean = true;
  /** Checks for PARAMETER */
  public parameter: boolean = true;
  /** Checks for RANGES */
  public ranges: boolean = true;
  /** Checks for COMMUNICATION */
  public communication: boolean = true;
  /** Checks for PACK */
  public pack: boolean = true;
  /** Checks for SELECT without INTO */
  public selectWithoutInto: boolean = true;
  /** FREE MEMORY, without ID */
  public freeMemory: boolean = true;
  /** Checks for EXIT FROM SQL */
  public exitFromSQL: boolean = true;
  /** Checks for SORT itab BY <fs> */
  public sortByFS: boolean = true;
  /** Checks for CALL TRANSFORMATION OBJECTS */
  public callTransformation: boolean = true;
  /** Check for POSIX REGEX usage: FIND/REPLACE REGEX, the posix methods of cl_abap_regex and cl_abap_matcher,
   * and regex = of the built-in string functions */
  public regex: boolean = true;
  /** Check for OCCURENCES vs OCCURRENCES usage */
  public occurences: boolean = true;
  /** Check for CLIENT SPECIFIED */
  public clientSpecified: boolean = true;
  /** Check for FORM DEFINITION */
  public formDefinition: boolean = true;
  /** Check for FORM IMPLEMENTATION */
  public formImplementation: boolean = true;
  /** Check for COMMON PART */
  public commonPart: boolean = true;
  /** Check for FIELD-GROUPS */
  public fieldGroups: boolean = true;
  /** Check for REPLACE INTO */
  public replaceInto: boolean = true;
  public loopExtract: boolean = true;
  public sortExtract: boolean = true;
  /** Checks for TRANSLATE statement */
  public translate: boolean = true;
  /** Checks for GET REFERENCE, only with language version Cloud, where it is deprecated */
  public getReference: boolean = true;
  /** Checks for obsolete offset and length specifications, e.g. field(*), field(+2), field+0 */
  public offsetAndLength: boolean = true;
}

export class ObsoleteStatement extends ABAPRule {

  private conf = new ObsoleteStatementConf();

  public getMetadata(): IRuleMetadata {
    return {
      key: "obsolete_statement",
      title: "Obsolete statements",
      shortDescription: `Checks for usages of certain obsolete statements`,
      tags: [RuleTag.SingleFile, RuleTag.Styleguide, RuleTag.Quickfix],
      extendedInformation: `
https://github.com/SAP/styleguides/blob/main/clean-abap/CleanABAP.md#prefer-functional-to-procedural-language-constructs

https://github.com/SAP/styleguides/blob/main/clean-abap/CleanABAP.md#avoid-obsolete-language-elements

SET EXTENDED CHECK: https://help.sap.com/doc/abapdocu_latest_index_htm/latest/en-us/abapset_extended_check.html

IS REQUESTED: https://help.sap.com/doc/abapdocu_latest_index_htm/latest/en-US/abenlogexp_requested.html

WITH HEADER LINE: https://help.sap.com/doc/abapdocu_latest_index_htm/latest/en-US/abapdata_header_line.html

FIELD-SYMBOLS STRUCTURE: https://help.sap.com/doc/abapdocu_latest_index_htm/latest/en-us/abapfield-symbols_obsolete_typing.html

TYPE-POOLS: from 702, https://help.sap.com/doc/abapdocu_latest_index_htm/latest/en-US/abennews-71-program_load.html

LOAD addition: from 702, https://help.sap.com/doc/abapdocu_latest_index_htm/latest/en-US/abennews-71-program_load.html

COMMUICATION: https://help.sap.com/doc/abapdocu_latest_index_htm/latest/en-us/abapcommunication.html

OCCURS: https://help.sap.com/doc/abapdocu_latest_index_htm/latest/en-us/abapdata_occurs.html

PARAMETER: https://help.sap.com/doc/abapdocu_latest_index_htm/latest/en-US/abapparameter.html

RANGES: https://help.sap.com/doc/abapdocu_latest_index_htm/latest/en-US/abapranges.html

PACK: https://help.sap.com/doc/abapdocu_latest_index_htm/latest/en-us/abappack.html

MOVE: https://help.sap.com/doc/abapdocu_latest_index_htm/latest/en-us/abapmove_obs.html

SELECT without INTO: https://help.sap.com/doc/abapdocu_latest_index_htm/latest/en-US/abapselect_obsolete.html
SELECT COUNT(*) is considered okay

FREE MEMORY: https://help.sap.com/doc/abapdocu_latest_index_htm/latest/en-us/abapfree_mem_id_obsolete.html

SORT BY FS: https://help.sap.com/doc/abapdocu_latest_index_htm/latest/en-US/abapsort_itab_obsolete.html

CALL TRANSFORMATION OBJECTS: https://help.sap.com/doc/abapdocu_latest_index_htm/latest/en-US/abapcall_transformation_objects.html

POSIX REGEX: https://help.sap.com/doc/abapdocu_latest_index_htm/latest/en-US/ABENREGEX_MIGRATING_POSIX.html

OCCURENCES: check for OCCURENCES vs OCCURRENCES

CLIENT SPECIFIED, from 754: https://help.sap.com/doc/abapdocu_latest_index_htm/latest/en-US/abapselect_client_obsolete.html

TRANSLATE: https://help.sap.com/docs/abap-cloud/abap-keywords-standard-abap/translate

GET REFERENCE: only with language version Cloud, where it is deprecated, use REF instead,
https://github.com/SAP-samples/abap-cheat-sheets/blob/main/19_ABAP_for_Cloud_Development.md

Offset and length: field(*), field(+2), and field+0 are obsolete.`,
      badExample: `REFRESH itab.

COMPUTE foo = 2 + 2.

MULTIPLY lv_foo BY 2.

INTERFACE intf LOAD.

IF foo IS SUPPLIED.
ENDIF.`,
    };
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: ObsoleteStatementConf) {
    this.conf = conf;
  }

  public runParsed(file: ABAPFile) {
    const issues: Issue[] = [];

    const statements = file.getStatements();
    let prev: Position | undefined = undefined;
    const configRelease = this.reg.getConfig().getRelease();

    for (const staNode of statements) {
      const sta = staNode.get();
      if ((sta instanceof Statements.Refresh && this.conf.refresh)
          || (sta instanceof Statements.Compute && this.conf.compute)
          || (sta instanceof Statements.Add && this.conf.add)
          || (sta instanceof Statements.Subtract && this.conf.subtract)
          || (sta instanceof Statements.ClassDefinitionLoad && this.conf.load && releaseAtLeast(configRelease, Release.v702))
          || (sta instanceof Statements.InterfaceLoad && this.conf.load && releaseAtLeast(configRelease, Release.v702))
          || (sta instanceof Statements.Multiply && this.conf.multiply)
          || (sta instanceof Statements.Divide && this.conf.divide)
          || (sta instanceof Statements.Move && this.conf.move
          && staNode.getTokens()[0].getStr().toUpperCase() === "MOVE"
          && staNode.getTokens()[1].getStr() !== "-"
          && staNode.getTokens()[1].getStr().toUpperCase() !== "EXACT")) {
        if (prev === undefined || staNode.getStart().getCol() !== prev.getCol() || staNode.getStart().getRow() !== prev.getRow()) {
          const message = "Statement \"" + staNode.getFirstToken().getStr() + "\" is obsolete";
          const fix = this.getFix(file, sta, staNode);
          const issue = Issue.atStatement(file, staNode, message, this.getMetadata().key, this.conf.severity, fix);
          issues.push(issue);
        }
        prev = staNode.getStart();
      }

      if (this.conf.setExtended && sta instanceof Statements.SetExtendedCheck) {
        const issue = Issue.atStatement(file, staNode, "SET EXTENDED CHECK is obsolete", this.getMetadata().key, this.conf.severity);
        issues.push(issue);
      }

      if (this.conf.communication && sta instanceof Statements.Communication) {
        const issue = Issue.atStatement(file, staNode, "COMMUNICATION is obsolete", this.getMetadata().key, this.conf.severity);
        issues.push(issue);
      }

      if (this.conf.commonPart && sta instanceof Statements.DataBegin && staNode.findDirectTokenByText("COMMON")) {
        const issue = Issue.atStatement(file, staNode, "COMMON PART is obsolete", this.getMetadata().key, this.conf.severity);
        issues.push(issue);
      }

      if (this.conf.replaceInto && sta instanceof Statements.Replace && staNode.findDirectTokenByText("INTO")) {
        const issue = Issue.atStatement(file, staNode, "REPLACE INTO is obsolete", this.getMetadata().key, this.conf.severity);
        issues.push(issue);
      }

      if (this.conf.pack && sta instanceof Statements.Pack) {
        const issue = Issue.atStatement(file, staNode, "PACK is obsolete", this.getMetadata().key, this.conf.severity);
        issues.push(issue);
      }

      if (this.conf.fieldGroups && sta instanceof Statements.FieldGroup) {
        const issue = Issue.atStatement(file, staNode, "FIELD-GROUPS is obsolete", this.getMetadata().key, this.conf.severity);
        issues.push(issue);
      }

      if (this.conf.parameter && sta instanceof Statements.Parameter) {
        const token = staNode.getFirstToken();

        if (token.getStr().toUpperCase() === "PARAMETER") {
          const fix = EditHelper.replaceToken(file, token, "PARAMETERS");
          const issue = Issue.atStatement(file, staNode, "Use PARAMETERS instead of PARAMETER", this.getMetadata().key, this.conf.severity, fix);
          issues.push(issue);
        }
      }

      if (this.conf.ranges && sta instanceof Statements.Ranges) {
        const children = staNode.getChildren();
        let fix = undefined;
        if (children.length === 5) {
          const simpleNameString = children[1].concatTokens();
          const fieldSubString = children[3].concatTokens();
          const replacement = "TYPES " + simpleNameString + " LIKE RANGE OF " + fieldSubString + ".";
          fix = EditHelper.replaceRange(file, staNode.getStart(), staNode.getEnd(), replacement);
        }

        const issue = Issue.atStatement(file, staNode, "Use LIKE RANGE OF instead of RANGES", this.getMetadata().key, this.conf.severity, fix);
        issues.push(issue);
      }

      if (this.conf.selectWithoutInto
          && (sta instanceof Statements.Select || sta instanceof Statements.SelectLoop)
          && staNode.findFirstExpression(Expressions.SQLIntoStructure) === undefined
          && staNode.findFirstExpression(Expressions.SQLIntoList) === undefined
          && staNode.findFirstExpression(Expressions.SQLIntoTable) === undefined) {
        const concat = staNode.findFirstExpression(Expressions.SQLFieldList)?.concatTokens().toUpperCase();
        if (concat !== "COUNT(*)" && concat !== "COUNT( * )") {
          const issue = Issue.atStatement(file, staNode, "SELECT without INTO", this.getMetadata().key, this.conf.severity);
          issues.push(issue);
        }
      }

      if (this.conf.requested && sta instanceof Statements.If) {
        for (const compare of staNode.findAllExpressions(Expressions.Compare)) {
          const token = compare.findDirectTokenByText("REQUESTED");
          if (token) {
            const fix = EditHelper.replaceToken(file, token, "SUPPLIED");
            const issue = Issue.atToken(file, token, "IS REQUESTED is obsolete", this.getMetadata().key, this.conf.severity, fix);
            issues.push(issue);
          }
        }
      }

      if (this.conf.occurs) {
        if ((sta instanceof Statements.Describe)
          || (sta instanceof Statements.Ranges)
          || (sta instanceof Statements.DataBegin)
          || (sta instanceof Statements.TypeBegin)) {
          const token = staNode.findDirectTokenByText("OCCURS");
          if (token) {
            const issue = Issue.atToken(file, token, "OCCURS is obsolete", this.getMetadata().key, this.conf.severity);
            issues.push(issue);
          }
        }

        for (const dataDef of staNode.findAllExpressions(Expressions.DataDefinition)) {
          const token = dataDef.findDirectExpression(Expressions.TypeTable)?.findDirectTokenByText("OCCURS");
          if (token) {
            const issue = Issue.atToken(file, token, "OCCURS is obsolete", this.getMetadata().key, this.conf.severity);
            issues.push(issue);
          }
        }
      }

      if (this.conf.withHeaderLine === true && sta instanceof Statements.Data) {
        if (staNode.concatTokens().toUpperCase().includes("WITH HEADER LINE")) {
          const token = staNode.getTokens().find(t => t.getStr().toUpperCase() === "WITH");
          if (token) {
            const issue = Issue.atToken(file, token, "WITH HEADER LINE is obsolete", this.getMetadata().key, this.conf.severity);
            issues.push(issue);
          }
        }
      }

      if (this.conf.fieldSymbolStructure && sta instanceof Statements.FieldSymbol){
        const token = staNode.findDirectTokenByText("STRUCTURE");
        if (token) {
          const issue = Issue.atToken(file, token, "FIELD-SYMBOLS ... STRUCTURE is obsolete", this.getMetadata().key, this.conf.severity);
          issues.push(issue);
        }
      }

      if (this.conf.typePools && sta instanceof Statements.TypePools && releaseAtLeast(configRelease, Release.v702)){
        const fix = EditHelper.deleteStatement(file, staNode);
        const issue = Issue.atStatement(file, staNode, "Statement \"TYPE-POOLS\" is obsolete", this.getMetadata().key, this.conf.severity, fix);
        issues.push(issue);
      }

      if (this.conf.freeMemory && sta instanceof Statements.FreeMemory) {
        const concat = staNode.concatTokens().toUpperCase();
        if (concat === "FREE MEMORY.") {
          const issue = Issue.atStatement(file, staNode, "Statement \"FREE MEMORY\" without ID is obsolete", this.getMetadata().key, this.conf.severity);
          issues.push(issue);
        }
      }

      if (this.conf.exitFromSQL && sta instanceof Statements.Exit) {
        const concat = staNode.concatTokens().toUpperCase();
        if (concat === "EXIT FROM SQL.") {
          const issue = Issue.atStatement(file, staNode, "Statement \"EXIT FROM SQL\" is obsolete", this.getMetadata().key, this.conf.severity);
          issues.push(issue);
        }
      }

      if (this.conf.sortByFS && sta instanceof Statements.Sort) {
        const afterBy = staNode.findExpressionAfterToken("BY");

        if (afterBy instanceof ExpressionNode && afterBy.get() instanceof SourceFieldSymbol) {
          const issue = Issue.atStatement(file, staNode, "Statement \"SORT itab BY <fs>\" is obsolete", this.getMetadata().key, this.conf.severity);
          issues.push(issue);
        }
      }

      if (this.conf.callTransformation && sta instanceof Statements.CallTransformation) {
        const objects = staNode.findExpressionAfterToken("OBJECTS");

        if (objects) {
          const issue = Issue.atStatement(file, staNode, "Use PARAMETERS instead of OBJECTS", this.getMetadata().key, this.conf.severity);
          issues.push(issue);
        }
      }

      if (this.conf.occurences && sta instanceof Statements.Replace) {
        const concat = staNode.concatTokens().toUpperCase();
        if (concat.includes(" OCCURENCES ")) {
          const issue = Issue.atStatement(file, staNode, "Use \"OCCURRENCES\"", this.getMetadata().key, this.conf.severity);
          issues.push(issue);
        }
      }

      if (this.conf.formDefinition && sta instanceof Statements.FormDefinition) {
        const issue = Issue.atStatement(file, staNode, "FORM DEFINITION", this.getMetadata().key, this.conf.severity);
        issues.push(issue);
      }

      if (this.conf.formImplementation && sta instanceof Statements.Form) {
        if (staNode.findDirectTokenByText("IMPLEMENTATION")) {
          const issue = Issue.atStatement(file, staNode, "FORM IMPLEMENTATION", this.getMetadata().key, this.conf.severity);
          issues.push(issue);
        }
      }

      if (this.conf.loopExtract && sta instanceof Statements.LoopExtract) {
        const issue = Issue.atStatement(file, staNode, "LOOP extract", this.getMetadata().key, this.conf.severity);
        issues.push(issue);
      }

      if (this.conf.sortExtract && sta instanceof Statements.SortDataset && staNode.getChildren().length === 2) {
        const issue = Issue.atStatement(file, staNode, "SORT extract", this.getMetadata().key, this.conf.severity);
        issues.push(issue);
      }

      if (this.conf.translate && sta instanceof Statements.Translate) {
        const fix = this.getTranslateFix(file, staNode);
        const issue = Issue.atStatement(file, staNode, "TRANSLATE is obsolete", this.getMetadata().key, this.conf.severity, fix);
        issues.push(issue);
      }

      // deprecated in ABAP for Cloud Development, it still compiles there
      if (this.conf.getReference && sta instanceof Statements.GetReference
          && this.reg.getConfig().getLanguageVersion() === LanguageVersion.Cloud) {
        const issue = Issue.atStatement(file, staNode, "GET REFERENCE is deprecated, use REF", this.getMetadata().key, this.conf.severity);
        issues.push(issue);
      }

      if (this.conf.offsetAndLength) {
        issues.push(...this.checkOffsetAndLength(file, staNode));
      }

      if (releaseAtLeast(configRelease, Release.v754) && this.conf.clientSpecified
          && (sta instanceof Statements.Select
          || sta instanceof Statements.SelectLoop
          || sta instanceof Statements.DeleteDatabase
          || sta instanceof Statements.InsertDatabase
          || sta instanceof Statements.ModifyDatabase
          || sta instanceof Statements.UpdateDatabase)) {
        const concat = staNode.concatTokens().toUpperCase();
        if (concat.includes(" CLIENT SPECIFIED")) {
          const issue = Issue.atStatement(file, staNode, "Use USING CLIENT", this.getMetadata().key, this.conf.severity);
          issues.push(issue);
        }
      }

      if (releaseAtLeast(configRelease, Release.v756) && this.conf.regex) {
        if (sta instanceof Statements.Find || sta instanceof Statements.Replace) {
          if (staNode.findFirstExpression(Expressions.FindType)?.concatTokens().includes("REGEX")) {
            const issue = Issue.atStatement(file, staNode, "REGEX obsolete, use PCRE", this.getMetadata().key, this.conf.severity);
            issues.push(issue);
          }
        } else {
          issues.push(...this.checkRegexBuiltin(file, staNode));
          const classNameExpression = staNode.findFirstExpression(Expressions.ClassName);
          const methodNameExpression = staNode.findFirstExpression(Expressions.MethodName);

          if (classNameExpression && methodNameExpression) {
            const className = classNameExpression.concatTokens();
            const methodName = methodNameExpression.concatTokens();

            if (className === "cl_abap_regex") {
              if (methodName === "create_posix") {
                const issue = Issue.atStatement(file, staNode, "create_posix obsolete, use create_pcre", this.getMetadata().key, this.conf.severity);
                issues.push(issue);
              }
            } else if (className === "cl_abap_matcher") {
              if (methodName.includes("posix")) {
                const issue = Issue.atStatement(file, staNode, "posix methods obsolete, use pcre methods", this.getMetadata().key, this.conf.severity);
                issues.push(issue);
              }
            }
          }
        }
      }
    }
    return issues;
  }

  /** Checks for obsolete offset/length specifications: field(*), field(+2), field+0 */
  private checkOffsetAndLength(file: ABAPFile, node: StatementNode | ExpressionNode): Issue[] {
    const issues: Issue[] = [];
    const children = node.getChildren();

    for (let i = 0; i < children.length; i++) {
      const child = children[i];
      if (!(child instanceof ExpressionNode)) {
        continue;
      }

      const expr = child.get();
      if (expr instanceof Expressions.FieldOffset) {
        if (child.concatTokens() === "+0") {
          const next = children[i + 1];
          const hasLength = next instanceof ExpressionNode && next.get() instanceof Expressions.FieldLength;
          if (!hasLength) {
            const start = child.getFirstToken().getStart();
            const end = child.getLastToken().getEnd();
            const fix = EditHelper.deleteRange(file, start, end);
            issues.push(Issue.atRange(file, start, end,
                                      "Obsolete offset +0", this.getMetadata().key, this.conf.severity, fix));
          }
        }
      } else if (expr instanceof Expressions.FieldLength) {
        const concat = child.concatTokens();
        if (concat === "(*)") {
          const prev = i > 0 ? children[i - 1] : undefined;
          const prevIsOffset = prev instanceof ExpressionNode && prev.get() instanceof Expressions.FieldOffset;
          if (!prevIsOffset) {
            const start = child.getFirstToken().getStart();
            const end = child.getLastToken().getEnd();
            const fix = EditHelper.deleteRange(file, start, end);
            issues.push(Issue.atRange(file, start, end,
                                      "Obsolete length (*)", this.getMetadata().key, this.conf.severity, fix));
          } else if (prev.concatTokens() === "+0") {
            const start = prev.getFirstToken().getStart();
            const end = child.getLastToken().getEnd();
            const fix = EditHelper.deleteRange(file, start, end);
            issues.push(Issue.atRange(file, start, end,
                                      "Obsolete offset and length +0(*)", this.getMetadata().key, this.conf.severity, fix));
          }
        } else if (concat.startsWith("(+")) {
          const start = child.getFirstToken().getStart();
          const end = child.getLastToken().getEnd();
          const plusToken = child.getTokens()[1];
          const fix = plusToken?.getStr() === "+" ? EditHelper.deleteToken(file, plusToken) : undefined;
          issues.push(Issue.atRange(file, start, end,
                                    "Obsolete '+' in length specification", this.getMetadata().key, this.conf.severity, fix));
        }
      }

      issues.push(...this.checkOffsetAndLength(file, child));
    }

    return issues;
  }

  /** the built-in string functions take a POSIX regular expression with "regex =", "pcre =" is the replacement */
  private checkRegexBuiltin(file: ABAPFile, statementNode: StatementNode): Issue[] {
    const issues: Issue[] = [];
    if (statementNode.getPragmas().some(p => p.getStr().toUpperCase() === "##REGEX_POSIX")) {
      return issues;
    }
    for (const call of statementNode.findAllExpressionsRecursive(Expressions.MethodCall)) {
      const name = call.findDirectExpression(Expressions.MethodName)?.concatTokens().toLowerCase();
      if (BuiltIn.hasOptionalParameter(name, "regex") === false) {
        continue;
      }
      // a built-in function is called without an object or class in front of it
      const chain = statementNode.findAllExpressionsRecursive(Expressions.MethodCallChain).find(c => c.getChildren().includes(call));
      if (chain === undefined || chain.getFirstChild() !== call) {
        continue;
      }
      const regex = call.findDirectExpression(Expressions.MethodCallParam)?.findDirectExpression(Expressions.ParameterListS)
        ?.findDirectExpressions(Expressions.ParameterS)
        .find(p => p.findDirectExpression(Expressions.ParameterName)?.concatTokens().toLowerCase() === "regex");
      if (regex !== undefined) {
        const message = "regex = of " + name + "( ) is POSIX, obsolete, use pcre =";
        issues.push(Issue.atToken(file, regex.getFirstToken(), message, this.getMetadata().key, this.conf.severity));
      }
    }
    return issues;
  }

  private getFix(file: ABAPFile, statement: IStatement, statementNode: StatementNode): IEdit | undefined {
    if (statement instanceof Statements.Refresh) {
      if (statementNode.getChildren().length === 6) {
        return undefined;
      }

      return EditHelper.replaceToken(file, statementNode.getFirstToken(), "CLEAR");
    } else if (statement instanceof Statements.Compute) {
      const children = statementNode.getChildren();
      if (statementNode.findDirectTokenByText("EXACT") === undefined) {
        const tokenForDeletion = statementNode.getFirstToken();
        let endPosition = tokenForDeletion.getEnd();
        endPosition = new Position(endPosition.getRow(), endPosition.getCol() + 1);
        return EditHelper.deleteRange(file, tokenForDeletion.getStart(), endPosition);
      } else {
        const targetString = children[2].concatTokens();
        const sourceString = children[4].concatTokens();
        const replacement = targetString + " = EXACT #( " + sourceString + " ).";
        return EditHelper.replaceRange(file, statementNode.getStart(), statementNode.getEnd(), replacement);
      }
    } else if (statement instanceof Statements.Add ||
            statement instanceof Statements.Subtract) {
      const children = statementNode.getChildren();
      const sourceString = children[1].concatTokens();
      const targetString = children[3].concatTokens();
      let replacement = "";

      if (statement instanceof Statements.Add) {
        replacement = targetString + " = " + targetString + " + " + sourceString + ".";
      } else if (statement instanceof Statements.Subtract) {
        replacement = targetString + " = " + targetString + " - " + sourceString + ".";
      }

      return EditHelper.replaceRange(file, statementNode.getStart(), statementNode.getEnd(), replacement);
    } else if (statement instanceof Statements.Multiply ||
          statement instanceof Statements.Divide) {
      const children = statementNode.getChildren();
      const targetString = children[1].concatTokens();
      const sourceString = children[3].concatTokens();
      let replacement = "";

      if (statement instanceof Statements.Multiply) {
        replacement = targetString + " = " + targetString + " * " + sourceString + ".";
      } else if (statement instanceof Statements.Divide) {
        replacement = targetString + " = " + targetString + " / " + sourceString + ".";
      }

      return EditHelper.replaceRange(file, statementNode.getStart(), statementNode.getEnd(), replacement);
    } else if (statement instanceof Statements.Move) {
      if (statementNode.getColon() !== undefined) {
        return undefined;
      }

      const children = statementNode.getChildren();
      const sourceString = children[1].concatTokens();
      const targetString = children[3].concatTokens();

      let operator = children[2].concatTokens().toUpperCase();
      if (operator === "TO") {
        operator = " = ";
      } else {
        operator = " ?= ";
      }

      const replacement = targetString + operator + sourceString + ".";

      return EditHelper.replaceRange(file, statementNode.getStart(), statementNode.getEnd(), replacement);
    } else if (statement instanceof Statements.ClassDefinitionLoad ||
            statement instanceof Statements.InterfaceLoad) {

      const token = statement instanceof Statements.ClassDefinitionLoad
        ? statementNode.getChildren()[3].getFirstToken()
        : statementNode.getChildren()[2].getFirstToken();

      let startPosition = token.getStart();
      startPosition = new Position(startPosition.getRow(), startPosition.getCol() - 1);
      return EditHelper.deleteRange(file, startPosition, token.getEnd());
    }

    return undefined;
  }

  /** TRANSLATE target TO UPPER|LOWER CASE, no fix for TRANSLATE target USING source */
  private getTranslateFix(file: ABAPFile, statementNode: StatementNode): IEdit | undefined {
    const target = statementNode.findDirectExpression(Expressions.Target)?.concatTokens();
    const upper = statementNode.findDirectTokenByText("UPPER") !== undefined;
    if (target === undefined || (upper === false && statementNode.findDirectTokenByText("LOWER") === undefined)) {
      return undefined;
    }
    const replacement = `${target} = ${upper ? "to_upper" : "to_lower"}( ${target} ).`;
    return EditHelper.replaceRange(file, statementNode.getStart(), statementNode.getEnd(), replacement);
  }
}
