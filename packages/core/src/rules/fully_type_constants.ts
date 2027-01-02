import {BasicRuleConfig} from "./_basic_rule_config";
import {ABAPRule} from "./_abap_rule";
import {Issue} from "../issue";
import * as Statements from "../abap/2_statements/statements";
import {StatementNode} from "../abap/nodes/statement_node";
import {Type, TypeTable, TypeStructure, NamespaceSimpleName, DefinitionName, DataDefinition} from "../abap/2_statements/expressions";
import {IRuleMetadata, RuleTag} from "./_irule";
import {ABAPFile} from "../abap/abap_file";

export class FullyTypeConsantsConf extends BasicRuleConfig {
  /** Add check for implicit data definition, require full typing. */
  public checkData: boolean = true;
  /** Add check for implicit type definition, require full typing. */
  public checkTypes?: boolean = true;
}

export class FullyTypeConstants extends ABAPRule {
  private conf = new FullyTypeConsantsConf();

  public getMetadata(): IRuleMetadata {
    return {
      key: "fully_type_constants",
      title: "Fully type constants",
      shortDescription: `Checks constants for full typing - no implicit typing allowed.`,
      badExample: "CONSTANTS foo VALUE 'a'.",
      goodExample: "CONSTANTS foo TYPE c LENGTH 1 VALUE 'a'.",
      tags: [RuleTag.SingleFile],
    };
  }

  private getDescription(type: string): string {
    return `Fully type ${type}, no implicit typing`;
  }

  public getConfig(): FullyTypeConsantsConf {
    return this.conf;
  }

  public setConfig(conf: FullyTypeConsantsConf): void {
    this.conf = conf;
    // Config.getEnabledRules() passes the raw abaplint.json object, which omits
    // checkTypes on existing configs. undefined keeps the default.
    if (this.conf.checkTypes === undefined) {
      this.conf.checkTypes = true;
    }
  }

  public runParsed(file: ABAPFile): Issue[] {
    const issues: Issue[] = [];
    let inEnum = false;

    for (const stat of file.getStatements()) {
      const statement = stat.get();
      if (statement instanceof Statements.TypeEnumBegin) {
        inEnum = true;
      } else if (statement instanceof Statements.TypeEnumEnd) {
        inEnum = false;
      } else if (inEnum === true && statement instanceof Statements.Type) {
        // enum values are Statements.Type, but cannot carry a TYPE clause
        continue;
      }

      if ((statement instanceof Statements.Constant
          || (this.conf.checkData === true && statement instanceof Statements.Data)
          || (this.conf.checkTypes !== false && statement instanceof Statements.Type))
          && this.isTyped(stat) === false) {
        if (statement instanceof Statements.Data && stat.findDirectExpression(DataDefinition) === undefined) {
          // unnamed field, eg. "DATA (10)." inside DATA BEGIN OF, cannot be typed
          continue;
        }

        let type: string;
        if (statement instanceof Statements.Constant) {
          type = "constant definition";
        } else if (statement instanceof Statements.Data) {
          type = "data definition";
        } else {
          type = "type definition";
        }

        let token = stat.findFirstExpression(NamespaceSimpleName)?.getFirstToken();
        if (token === undefined) {
          token = stat.findFirstExpression(DefinitionName)?.getFirstToken();
        }
        if (token === undefined) {
          const start = stat.getFirstToken().getStart();
          throw new Error(`fully type constants: unexpected node, ${file.getFilename()}, row ${
            start.getRow()}, col ${start.getCol()}, statement "${stat.concatTokens()}"`);
        }

        issues.push(
          Issue.atToken(
            file,
            token,
            this.getDescription(type),
            this.getMetadata().key,
            this.conf.severity));
      }
    }
    return issues;
  }

  private isTyped(stat: StatementNode): boolean {
    if (stat.findFirstExpression(Type) || stat.findFirstExpression(TypeTable)) {
      return true;
    }
    // LOB HANDLE, CLIENT SPECIFIED and TYPE ANY STRUCTURE are inline sequences on
    // Statements.Type, not Expression nodes. A direct TYPE token is explicit typing.
    // LIKE is part of Expressions.Type / TypeTable. TypeStructure is its own expression.
    if (stat.get() instanceof Statements.Type) {
      return stat.findFirstExpression(TypeStructure) !== undefined
        || stat.findDirectTokenByText("TYPE") !== undefined;
    }
    return false;
  }
}