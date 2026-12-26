# Orbit no iPhone

O app requer iOS 17 ou posterior. A aba **Hoje** usa a conta e os hábitos do Supabase do Orbit. **Completo** abre a versão web dentro do app, com histórico, importação, gráficos e edição de hábitos. A aba web tem sua própria sessão e pode pedir o login uma vez.

## Instalar pelo iLoader

1. Abra a execução **Orbit iOS** do GitHub Actions e baixe o artefato **Orbit-iPhone-unsigned**.
2. Extraia `Orbit-unsigned.ipa` e abra em **Import IPA** no iLoader com o iPhone conectado.
3. Instale o app com a extensão `OrbitWidgets`. Abra o Orbit e entre com sua conta.
4. Adicione **Orbit · Hoje** à Tela de Início. O widget pequeno mostra um hábito e o médio mostra até três. Toque no círculo para marcar ou desmarcar o hábito.

O app e o widget compartilham a sessão pelo Keychain de um App Group. O app acompanha o identificador que o iLoader 2.3.8 atribui ao assinar os dois componentes. Se o widget mostrar que a assinatura não habilitou o acesso, confira se seu instalador provisionou o mesmo grupo nos dois componentes.

## Compilar no macOS

```sh
cd ios
brew install xcodegen
xcodegen generate
open Orbit.xcodeproj
```

Para rodar pelo Xcode em um dispositivo, selecione seu time nos dois targets e provisione o grupo `group.dev.lucas.orbit`. O arquivo `Config/Supabase.plist` tem o endereço e a chave pública `anon` já distribuídos pelo Orbit web. A sessão de cada usuário é obtida no login.
