# Recursos visuais da 1.0.52

O modelo do atleta é original. O script scripts/figure.mjs constrói a malha, o esqueleto articulado e o arquivo GLB com compressão meshopt durante o build. Não inclui imagens da referência, arquivos Mixamo ou modelos de terceiros.

As linhas de src/data/poses/atlas.json são quadros em graus Euler. A ordem é rotação do corpo, tronco, braço, cotovelo, quadril, joelho, abertura das pernas, elevação lateral dos braços e, opcionalmente, quadril e joelho direitos. Os seis primeiros ângulos usam o eixo X e os dois seguintes usam Z espelhado entre os lados.

[free-exercise-db](https://github.com/yuhonas/free-exercise-db/tree/1970b4a8326c2e2f65d289aca7f9b7420fddf48e) disponibiliza os dados JSON sob [The Unlicense](https://github.com/yuhonas/free-exercise-db/blob/1970b4a8326c2e2f65d289aca7f9b7420fddf48e/LICENSE). O README distingue os direitos das fotos e remete à [discussão 13](https://github.com/yuhonas/free-exercise-db/issues/13). As fotos permanecem na origem. O modo praça usa cache local por solicitação do usuário.

O pacote MediaPipe Tasks Vision fornece o runtime usado com [Pose Landmarker Lite](https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker). O build verifica a integridade do modelo antes de empacotá-lo. Nenhum quadro da câmera é enviado a um servidor.
