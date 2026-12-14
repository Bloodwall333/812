// Fonte: https://github.com/yuhonas/free-exercise-db (The Unlicense para os dados; fotos referenciadas na origem).
export type Grupo='puxada'|'empurrada'|'pernas'|'core'|'mobilidade';
export type Equipamento='nenhum'|'barra'|'paralelas'|'banco'|'parede';
export interface Exercise {id:string;nome:string;aliases:string[];grupo:Grupo;nivel:string;equipamento:Equipamento;musculos:string[];fotos:string[];instrucoesOriginais:string[]}
export const photoURL=(path:string)=>'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/'+path.split('/').map(encodeURIComponent).join('/');
export const exercises:Exercise[]=[
 {
  "id": "3_4_Sit-Up",
  "nome": "Abdominal parcial",
  "aliases": [
   "3/4 Sit-Up"
  ],
  "grupo": "core",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "abdômen"
  ],
  "fotos": [
   "3_4_Sit-Up/0.jpg",
   "3_4_Sit-Up/1.jpg"
  ],
  "instrucoesOriginais": [
   "Lie down on the floor and secure your feet. Your legs should be bent at the knees.",
   "Place your hands behind or to the side of your head. You will begin with your back on the ground. This will be your starting position.",
   "Flex your hips and spine to raise your torso toward your knees.",
   "At the top of the contraction your torso should be perpendicular to the ground. Reverse the motion, going only ¾ of the way down.",
   "Repeat for the recommended amount of repetitions."
  ]
 },
 {
  "id": "90_90_Hamstring",
  "nome": "Alongamento posterior 90/90",
  "aliases": [
   "90/90 Hamstring"
  ],
  "grupo": "mobilidade",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "posteriores da coxa",
   "panturrilhas"
  ],
  "fotos": [
   "90_90_Hamstring/0.jpg",
   "90_90_Hamstring/1.jpg"
  ],
  "instrucoesOriginais": [
   "Lie on your back, with one leg extended straight out.",
   "With the other leg, bend the hip and knee to 90 degrees. You may brace your leg with your hands if necessary. This will be your starting position.",
   "Extend your leg straight into the air, pausing briefly at the top. Return the leg to the starting position.",
   "Repeat for 10-20 repetitions, and then switch to the other leg."
  ]
 },
 {
  "id": "Adductor_Groin",
  "nome": "Alongamento dos adutores",
  "aliases": [
   "Adductor/Groin"
  ],
  "grupo": "mobilidade",
  "nivel": "intermediário",
  "equipamento": "nenhum",
  "musculos": [
   "adutores"
  ],
  "fotos": [
   "Adductor_Groin/0.jpg",
   "Adductor_Groin/1.jpg"
  ],
  "instrucoesOriginais": [
   "Lie on your back with your feet raised towards the ceiling.",
   "Have your partner hold your feet or ankles. Abduct your legs as far as you can. This will be your starting position.",
   "Attempt to squeeze your legs together for 10 or more seconds, while your partner prevents you from doing so.",
   "Now, relax the muscles in your legs as your partner pushes your feet apart, stretching as far as is comfortable for you. Be sure to let your partner know when the stretch is adequate to prevent overstretching or injury."
  ]
 },
 {
  "id": "Air_Bike",
  "nome": "Abdominal bicicleta",
  "aliases": [
   "Air Bike"
  ],
  "grupo": "core",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "abdômen"
  ],
  "fotos": [
   "Air_Bike/0.jpg",
   "Air_Bike/1.jpg"
  ],
  "instrucoesOriginais": [
   "Lie flat on the floor with your lower back pressed to the ground. For this exercise, you will need to put your hands beside your head. Be careful however to not strain with the neck as you perform it. Now lift your shoulders into the crunch position.",
   "Bring knees up to where they are perpendicular to the floor, with your lower legs parallel to the floor. This will be your starting position.",
   "Now simultaneously, slowly go through a cycle pedal motion kicking forward with the right leg and bringing in the knee of the left leg. Bring your right elbow close to your left knee by crunching to the side, as you breathe out.",
   "Go back to the initial position as you breathe in.",
   "Crunch to the opposite side as you cycle your legs and bring closer your left elbow to your right knee and exhale.",
   "Continue alternating in this manner until all of the recommended repetitions for each side have been completed."
  ]
 },
 {
  "id": "All_Fours_Quad_Stretch",
  "nome": "Alongamento de quadríceps em quatro apoios",
  "aliases": [
   "All Fours Quad Stretch"
  ],
  "grupo": "mobilidade",
  "nivel": "intermediário",
  "equipamento": "nenhum",
  "musculos": [
   "quadríceps",
   "quadríceps"
  ],
  "fotos": [
   "All_Fours_Quad_Stretch/0.jpg",
   "All_Fours_Quad_Stretch/1.jpg"
  ],
  "instrucoesOriginais": [
   "Start off on your hands and knees, then lift your leg off the floor and hold the foot with your hand.",
   "Use your hand to hold the foot or ankle, keeping the knee fully flexed, stretching the quadriceps and hip flexors.",
   "Focus on extending your hips, thrusting them towards the floor. Hold for 10-20 seconds and then switch sides."
  ]
 },
 {
  "id": "Alternate_Heel_Touchers",
  "nome": "Toque alternado nos calcanhares",
  "aliases": [
   "Alternate Heel Touchers"
  ],
  "grupo": "core",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "abdômen"
  ],
  "fotos": [
   "Alternate_Heel_Touchers/0.jpg",
   "Alternate_Heel_Touchers/1.jpg"
  ],
  "instrucoesOriginais": [
   "Lie on the floor with the knees bent and the feet on the floor around 18-24 inches apart. Your arms should be extended by your side. This will be your starting position.",
   "Crunch over your torso forward and up about 3-4 inches to the right side and touch your right heel as you hold the contraction for a second. Exhale while performing this movement.",
   "Now go back slowly to the starting position as you inhale.",
   "Now crunch over your torso forward and up around 3-4 inches to the left side and touch your left heel as you hold the contraction for a second. Exhale while performing this movement and then go back to the starting position as you inhale. Now that both heels have been touched, that is considered 1 repetition.",
   "Continue alternating sides in this manner until all prescribed repetitions are done."
  ]
 },
 {
  "id": "Alternate_Leg_Diagonal_Bound",
  "nome": "Salto diagonal alternado",
  "aliases": [
   "Alternate Leg Diagonal Bound"
  ],
  "grupo": "pernas",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "quadríceps",
   "abdutores",
   "adutores",
   "panturrilhas",
   "glúteos",
   "posteriores da coxa"
  ],
  "fotos": [
   "Alternate_Leg_Diagonal_Bound/0.jpg",
   "Alternate_Leg_Diagonal_Bound/1.jpg"
  ],
  "instrucoesOriginais": [
   "Assume a comfortable stance with one foot slightly in front of the other.",
   "Begin by pushing off with the front leg, driving the opposite knee forward and as high as possible before landing. Attempt to cover as much distance to each side with each bound.",
   "It may help to use a line on the ground to gauge distance from side to side.",
   "Repeat the sequence with the other leg."
  ]
 },
 {
  "id": "Ankle_Circles",
  "nome": "Círculos de tornozelo",
  "aliases": [
   "Ankle Circles"
  ],
  "grupo": "mobilidade",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "panturrilhas"
  ],
  "fotos": [
   "Ankle_Circles/0.jpg",
   "Ankle_Circles/1.jpg"
  ],
  "instrucoesOriginais": [
   "Use a sturdy object like a squat rack to hold yourself.",
   "Lift the right leg in the air (just around 2 inches from the floor) and perform a circular motion with the big toe. Pretend that you are drawing a big circle with it. Tip: One circle equals 1 repetition. Breathe normally as you perform the movement.",
   "When you are done with the right foot, then repeat with the left leg."
  ]
 },
 {
  "id": "Ankle_On_The_Knee",
  "nome": "Alongamento de glúteos com perna cruzada",
  "aliases": [
   "Ankle On The Knee"
  ],
  "grupo": "mobilidade",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "glúteos"
  ],
  "fotos": [
   "Ankle_On_The_Knee/0.jpg",
   "Ankle_On_The_Knee/1.jpg"
  ],
  "instrucoesOriginais": [
   "From a lying position, bend your knees and keep your feet on the floor.",
   "Place your ankle of one foot on your opposite knee.",
   "Grasp the thigh or knee of the bottom leg and pull both of your legs into the chest. Relax your neck and shoulders. Hold for 10-20 seconds and then switch sides."
  ]
 },
 {
  "id": "Arm_Circles",
  "nome": "Círculos de braços",
  "aliases": [
   "Arm Circles"
  ],
  "grupo": "mobilidade",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "ombros",
   "trapézio"
  ],
  "fotos": [
   "Arm_Circles/0.jpg",
   "Arm_Circles/1.jpg"
  ],
  "instrucoesOriginais": [
   "Stand up and extend your arms straight out by the sides. The arms should be parallel to the floor and perpendicular (90-degree angle) to your torso. This will be your starting position.",
   "Slowly start to make circles of about 1 foot in diameter with each outstretched arm. Breathe normally as you perform the movement.",
   "Continue the circular motion of the outstretched arms for about ten seconds. Then reverse the movement, going the opposite direction."
  ]
 },
 {
  "id": "Bench_Dips",
  "nome": "Mergulho no banco",
  "aliases": [
   "Bench Dips"
  ],
  "grupo": "empurrada",
  "nivel": "iniciante",
  "equipamento": "banco",
  "musculos": [
   "tríceps",
   "peitoral",
   "ombros"
  ],
  "fotos": [
   "Bench_Dips/0.jpg",
   "Bench_Dips/1.jpg"
  ],
  "instrucoesOriginais": [
   "For this exercise you will need to place a bench behind your back. With the bench perpendicular to your body, and while looking away from it, hold on to the bench on its edge with the hands fully extended, separated at shoulder width. The legs will be extended forward, bent at the waist and perpendicular to your torso. This will be your starting position.",
   "Slowly lower your body as you inhale by bending at the elbows until you lower yourself far enough to where there is an angle slightly smaller than 90 degrees between the upper arm and the forearm. Tip: Keep the elbows as close as possible throughout the movement. Forearms should always be pointing down.",
   "Using your triceps to bring your torso up again, lift yourself back to the starting position.",
   "Repeat for the recommended amount of repetitions."
  ]
 },
 {
  "id": "Bench_Jump",
  "nome": "Salto no banco",
  "aliases": [
   "Bench Jump"
  ],
  "grupo": "pernas",
  "nivel": "intermediário",
  "equipamento": "banco",
  "musculos": [
   "quadríceps",
   "panturrilhas",
   "glúteos",
   "posteriores da coxa"
  ],
  "fotos": [
   "Bench_Jump/0.jpg",
   "Bench_Jump/1.jpg"
  ],
  "instrucoesOriginais": [
   "Begin with a box or bench 1-2 feet in front of you. Stand with your feet shoulder width apart. This will be your starting position.",
   "Perform a short squat in preparation for the jump; swing your arms behind you.",
   "Rebound out of this position, extending through the hips, knees, and ankles to jump as high as possible. Swing your arms forward and up.",
   "Jump over the bench, landing with the knees bent, absorbing the impact through the legs.",
   "Turn around and face the opposite direction, then jump back over the bench."
  ]
 },
 {
  "id": "Bent-Knee_Hip_Raise",
  "nome": "Elevação de quadril com joelhos flexionados",
  "aliases": [
   "Bent-Knee Hip Raise"
  ],
  "grupo": "core",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "abdômen"
  ],
  "fotos": [
   "Bent-Knee_Hip_Raise/0.jpg",
   "Bent-Knee_Hip_Raise/1.jpg"
  ],
  "instrucoesOriginais": [
   "Lay flat on the floor with your arms next to your sides.",
   "Now bend your knees at around a 75 degree angle and lift your feet off the floor by around 2 inches.",
   "Using your lower abs, bring your knees in towards you as you maintain the 75 degree angle bend in your legs. Continue this movement until you raise your hips off of the floor by rolling your pelvis backward. Breathe out as you perform this portion of the movement. Tip: At the end of the movement your knees will be over your chest.",
   "Squeeze your abs at the top of the movement for a second and then return to the starting position slowly as you breathe in. Tip: Maintain a controlled motion at all times.",
   "Repeat for the recommended amount of repetitions."
  ]
 },
 {
  "id": "Body-Up",
  "nome": "Extensão de cotovelos no chão",
  "aliases": [
   "Body-Up"
  ],
  "grupo": "empurrada",
  "nivel": "intermediário",
  "equipamento": "nenhum",
  "musculos": [
   "tríceps",
   "abdômen",
   "antebraços"
  ],
  "fotos": [
   "Body-Up/0.jpg",
   "Body-Up/1.jpg"
  ],
  "instrucoesOriginais": [
   "Assume a plank position on the ground. You should be supporting your bodyweight on your toes and forearms, keeping your torso straight. Your forearms should be shoulder-width apart. This will be your starting position.",
   "Pressing your palms firmly into the ground, extend through the elbows to raise your body from the ground. Keep your torso rigid as you perform the movement.",
   "Slowly lower your forearms back to the ground by allowing the elbows to flex.",
   "Repeat."
  ]
 },
 {
  "id": "Bodyweight_Squat",
  "nome": "Agachamento livre",
  "aliases": [
   "Bodyweight Squat"
  ],
  "grupo": "pernas",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "quadríceps",
   "glúteos",
   "posteriores da coxa"
  ],
  "fotos": [
   "Bodyweight_Squat/0.jpg",
   "Bodyweight_Squat/1.jpg"
  ],
  "instrucoesOriginais": [
   "Stand with your feet shoulder width apart. You can place your hands behind your head. This will be your starting position.",
   "Begin the movement by flexing your knees and hips, sitting back with your hips.",
   "Continue down to full depth if you are able,and quickly reverse the motion until you return to the starting position. As you squat, keep your head and chest up and push your knees out."
  ]
 },
 {
  "id": "Bodyweight_Walking_Lunge",
  "nome": "Avanço caminhando",
  "aliases": [
   "Bodyweight Walking Lunge"
  ],
  "grupo": "pernas",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "quadríceps",
   "panturrilhas",
   "glúteos",
   "posteriores da coxa"
  ],
  "fotos": [
   "Bodyweight_Walking_Lunge/0.jpg",
   "Bodyweight_Walking_Lunge/1.jpg"
  ],
  "instrucoesOriginais": [
   "Begin standing with your feet shoulder width apart and your hands on your hips.",
   "Step forward with one leg, flexing the knees to drop your hips. Descend until your rear knee nearly touches the ground. Your posture should remain upright, and your front knee should stay above the front foot.",
   "Drive through the heel of your lead foot and extend both knees to raise yourself back up.",
   "Step forward with your rear foot, repeating the lunge on the opposite leg."
  ]
 },
 {
  "id": "Bottoms_Up",
  "nome": "Elevação de quadril e pernas",
  "aliases": [
   "Bottoms Up"
  ],
  "grupo": "core",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "abdômen"
  ],
  "fotos": [
   "Bottoms_Up/0.jpg",
   "Bottoms_Up/1.jpg"
  ],
  "instrucoesOriginais": [
   "Begin by lying on your back on the ground. Your legs should be straight and your arms at your side. This will be your starting position.",
   "To perform the movement, tuck the knees toward your chest by flexing the hips and knees. Following this, extend your legs directly above you so that they are perpendicular to the ground. Rotate and elevate your pelvis to raise your glutes from the floor.",
   "After a brief pause, return to the starting position."
  ]
 },
 {
  "id": "Butt-Ups",
  "nome": "Elevação de quadril em prancha",
  "aliases": [
   "Butt-Ups"
  ],
  "grupo": "core",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "abdômen"
  ],
  "fotos": [
   "Butt-Ups/0.jpg",
   "Butt-Ups/1.jpg"
  ],
  "instrucoesOriginais": [
   "Begin a pushup position but with your elbows on the ground and resting on your forearms. Your arms should be bent at a 90 degree angle.",
   "Arch your back slightly out rather than keeping your back completely straight.",
   "Raise your glutes toward the ceiling, squeezing your abs tightly to close the distance between your ribcage and hips. The end result will be that you'll end up in a high bridge position. Exhale as you perform this portion of the movement.",
   "Lower back down slowly to your starting position as you breathe in. Tip: Don't let your back sag downwards.",
   "Repeat for the recommended amount of repetitions."
  ]
 },
 {
  "id": "Butt_Lift_Bridge",
  "nome": "Ponte de glúteos",
  "aliases": [
   "Butt Lift (Bridge)"
  ],
  "grupo": "core",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "glúteos",
   "posteriores da coxa"
  ],
  "fotos": [
   "Butt_Lift_Bridge/0.jpg",
   "Butt_Lift_Bridge/1.jpg"
  ],
  "instrucoesOriginais": [
   "Lie flat on the floor on your back with the hands by your side and your knees bent. Your feet should be placed around shoulder width. This will be your starting position.",
   "Pushing mainly with your heels, lift your hips off the floor while keeping your back straight. Breathe out as you perform this part of the motion and hold at the top for a second.",
   "Slowly go back to the starting position as you breathe in."
  ]
 },
 {
  "id": "Calf_Stretch_Elbows_Against_Wall",
  "nome": "Alongamento de panturrilha na parede",
  "aliases": [
   "Calf Stretch Elbows Against Wall"
  ],
  "grupo": "mobilidade",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "panturrilhas"
  ],
  "fotos": [
   "Calf_Stretch_Elbows_Against_Wall/0.jpg",
   "Calf_Stretch_Elbows_Against_Wall/1.jpg"
  ],
  "instrucoesOriginais": [
   "Stand facing a wall from a couple feet away.",
   "Lean against the wall, placing your weight on your forearms.",
   "Attempt to keep your heels on the ground. Hold for 10-20 seconds. You may move further or closer the wall, making it more or less difficult, respectively."
  ]
 },
 {
  "id": "Calf_Stretch_Hands_Against_Wall",
  "nome": "Alongamento de panturrilha com mãos na parede",
  "aliases": [
   "Calf Stretch Hands Against Wall"
  ],
  "grupo": "mobilidade",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "panturrilhas"
  ],
  "fotos": [
   "Calf_Stretch_Hands_Against_Wall/0.jpg",
   "Calf_Stretch_Hands_Against_Wall/1.jpg"
  ],
  "instrucoesOriginais": [
   "Stand facing a wall from several feet away. Stagger your stance, placing one foot forward.",
   "Lean forward and rest your hands on the wall, keeping your heel, hip and head in a straight line.",
   "Attempt to keep your heel on the ground. Hold for 10-20 seconds and then switch sides."
  ]
 },
 {
  "id": "Carioca_Quick_Step",
  "nome": "Passada lateral cruzada",
  "aliases": [
   "Carioca Quick Step"
  ],
  "grupo": "pernas",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "adutores",
   "abdômen",
   "abdutores",
   "panturrilhas",
   "glúteos",
   "posteriores da coxa",
   "quadríceps"
  ],
  "fotos": [
   "Carioca_Quick_Step/0.jpg",
   "Carioca_Quick_Step/1.jpg"
  ],
  "instrucoesOriginais": [
   "Begin with your feet a few inches apart and your left arm up in a relaxed, athletic position.",
   "With your right foot, quick step behind and pull the knee up.",
   "Fire your arms back up when you pull the right knee, being sure that your knee goes straight up and down. Avoid turning your feet as you move and continue to look forward as you move to the side."
  ]
 },
 {
  "id": "Cat_Stretch",
  "nome": "Mobilidade gato",
  "aliases": [
   "Cat Stretch"
  ],
  "grupo": "mobilidade",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "lombar",
   "costas médias",
   "trapézio"
  ],
  "fotos": [
   "Cat_Stretch/0.jpg",
   "Cat_Stretch/1.jpg"
  ],
  "instrucoesOriginais": [
   "Position yourself on the floor on your hands and knees.",
   "Pull your belly in and round your spine, lower back, shoulders, and neck, letting your head drop.",
   "Hold for 15 seconds."
  ]
 },
 {
  "id": "Childs_Pose",
  "nome": "Postura da criança",
  "aliases": [
   "Child's Pose"
  ],
  "grupo": "mobilidade",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "lombar",
   "glúteos",
   "costas médias"
  ],
  "fotos": [
   "Childs_Pose/0.jpg",
   "Childs_Pose/1.jpg"
  ],
  "instrucoesOriginais": [
   "Get on your hands and knees, walk your hands in front of you.",
   "Lower your buttocks down to sit on your heels. Let your arms drag along the floor as you sit back to stretch your entire spine.",
   "Once you settle onto your heels, bring your hands next to your feet and relax. \"breathe\" into your back. Rest your forehead on the floor. Avoid this position if you have knee problems."
  ]
 },
 {
  "id": "Chin-Up",
  "nome": "Barra fixa supinada",
  "aliases": [
   "Chin-Up"
  ],
  "grupo": "puxada",
  "nivel": "iniciante",
  "equipamento": "barra",
  "musculos": [
   "dorsais",
   "bíceps",
   "antebraços",
   "costas médias"
  ],
  "fotos": [
   "Chin-Up/0.jpg",
   "Chin-Up/1.jpg"
  ],
  "instrucoesOriginais": [
   "Grab the pull-up bar with the palms facing your torso and a grip closer than the shoulder width.",
   "As you have both arms extended in front of you holding the bar at the chosen grip width, keep your torso as straight as possible while creating a curvature on your lower back and sticking your chest out. This is your starting position. Tip: Keeping the torso as straight as possible maximizes biceps stimulation while minimizing back involvement.",
   "As you breathe out, pull your torso up until your head is around the level of the pull-up bar. Concentrate on using the biceps muscles in order to perform the movement. Keep the elbows close to your body. Tip: The upper torso should remain stationary as it moves through space and only the arms should move. The forearms should do no other work other than hold the bar.",
   "After a second of squeezing the biceps in the contracted position, slowly lower your torso back to the starting position; when your arms are fully extended. Breathe in as you perform this portion of the movement.",
   "Repeat this motion for the prescribed amount of repetitions."
  ]
 },
 {
  "id": "Clock_Push-Up",
  "nome": "Flexão em relógio",
  "aliases": [
   "Clock Push-Up"
  ],
  "grupo": "empurrada",
  "nivel": "intermediário",
  "equipamento": "nenhum",
  "musculos": [
   "peitoral",
   "ombros",
   "tríceps"
  ],
  "fotos": [
   "Clock_Push-Up/0.jpg",
   "Clock_Push-Up/1.jpg"
  ],
  "instrucoesOriginais": [
   "Move into a prone position on the floor, supporting your weight on your hands and toes.",
   "Your arms should be fully extended with the hands around shoulder width. Keep your body straight throughout the movement. This will be your starting position.",
   "Descend by flexing at the elbow, lowering your chest toward the ground.",
   "At the bottom, reverse the motion by pushing yourself up through elbow extension as quickly as possible until you are air borne. Aim to \"jump\" 12-18 inches to one side.",
   "As you accelerate up, move your outside foot away from your direction of travel. Leaving the ground, shift your body about 30 degrees for the next repetition.",
   "Return to the starting position and repeat the exercise, working all the way around until you are back where you started."
  ]
 },
 {
  "id": "Cocoons",
  "nome": "Abdominal encolhido",
  "aliases": [
   "Cocoons"
  ],
  "grupo": "core",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "abdômen"
  ],
  "fotos": [
   "Cocoons/0.jpg",
   "Cocoons/1.jpg"
  ],
  "instrucoesOriginais": [
   "Begin by lying on your back on the ground. Your legs should be straight and your arms extended behind your head. This will be your starting position.",
   "To perform the movement, tuck the knees toward your chest, rotating your pelvis to lift your glutes from the floor. As you do so, flex the spine, bringing your arms back over your head to perform a simultaneous crunch motion.",
   "After a brief pause, return to the starting position."
  ]
 },
 {
  "id": "Cross-Body_Crunch",
  "nome": "Abdominal cruzado",
  "aliases": [
   "Cross-Body Crunch"
  ],
  "grupo": "core",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "abdômen"
  ],
  "fotos": [
   "Cross-Body_Crunch/0.jpg",
   "Cross-Body_Crunch/1.jpg"
  ],
  "instrucoesOriginais": [
   "Lie flat on your back and bend your knees about 60 degrees.",
   "Keep your feet flat on the floor and place your hands loosely behind your head. This will be your starting position.",
   "Now curl up and bring your right elbow and shoulder across your body while bring your left knee in toward your left shoulder at the same time. Reach with your elbow and try to touch your knee. Exhale as you perform this movement. Tip: Try to bring your shoulder up towards your knee rather than just your elbow and remember that the key is to contract the abs as you perform the movement; not just to move the elbow.",
   "Now go back down to the starting position as you inhale and repeat with the left elbow and the right knee.",
   "Continue alternating in this manner until all prescribed repetitions are done."
  ]
 },
 {
  "id": "Crunch_-_Hands_Overhead",
  "nome": "Abdominal com braços acima da cabeça",
  "aliases": [
   "Crunch - Hands Overhead"
  ],
  "grupo": "core",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "abdômen"
  ],
  "fotos": [
   "Crunch_-_Hands_Overhead/0.jpg",
   "Crunch_-_Hands_Overhead/1.jpg"
  ],
  "instrucoesOriginais": [
   "Lie on the floor with your back flat and knees bent with around a 60-degree angle between the hamstrings and the calves.",
   "Keep your feet flat on the floor and stretch your arms overhead with your palms crossed. This will be your starting position.",
   "Curl your upper body forward and bring your shoulder blades just off the floor. At all times, keep your arms aligned with your head, neck and shoulder. Don't move them forward from that position. Exhale as you perform this portion of the movement and hold the contraction for a second.",
   "Slowly lower down to the starting position as you inhale.",
   "Repeat for the recommended amount of repetitions."
  ]
 },
 {
  "id": "Crunches",
  "nome": "Abdominal curto",
  "aliases": [
   "Crunches"
  ],
  "grupo": "core",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "abdômen"
  ],
  "fotos": [
   "Crunches/0.jpg",
   "Crunches/1.jpg"
  ],
  "instrucoesOriginais": [
   "Lie flat on your back with your feet flat on the ground, or resting on a bench with your knees bent at a 90 degree angle. If you are resting your feet on a bench, place them three to four inches apart and point your toes inward so they touch.",
   "Now place your hands lightly on either side of your head keeping your elbows in. Tip: Don't lock your fingers behind your head.",
   "While pushing the small of your back down in the floor to better isolate your abdominal muscles, begin to roll your shoulders off the floor.",
   "Continue to push down as hard as you can with your lower back as you contract your abdominals and exhale. Your shoulders should come up off the floor only about four inches, and your lower back should remain on the floor. At the top of the movement, contract your abdominals hard and keep the contraction for a second. Tip: Focus on slow, controlled movement - don't cheat yourself by using momentum.",
   "After the one second contraction, begin to come down slowly again to the starting position as you inhale.",
   "Repeat for the recommended amount of repetitions."
  ]
 },
 {
  "id": "Dead_Bug",
  "nome": "Inseto morto",
  "aliases": [
   "Dead Bug"
  ],
  "grupo": "core",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "abdômen"
  ],
  "fotos": [
   "Dead_Bug/0.jpg",
   "Dead_Bug/1.jpg"
  ],
  "instrucoesOriginais": [
   "Begin lying on your back with your hands extended above you toward the ceiling.",
   "Bring your feet, knees, and hips up to 90 degrees.",
   "Exhale hard to bring your ribcage down and flatten your back onto the floor, rotating your pelvis up and squeezing your glutes. Hold this position throughout the movement. This will be your starting position.",
   "Initiate the exercise by extending one leg, straightening the knee and hip to bring the leg just above the ground.",
   "Maintain the position of your lumbar and pelvis as you perform the movement, as your back is going to want to arch.",
   "Stay tight and return the working leg to the starting position.",
   "Repeat on the opposite side, alternating until the set is complete."
  ]
 },
 {
  "id": "Decline_Push-Up",
  "nome": "Flexão declinada",
  "aliases": [
   "Decline Push-Up"
  ],
  "grupo": "empurrada",
  "nivel": "iniciante",
  "equipamento": "banco",
  "musculos": [
   "peitoral",
   "ombros",
   "tríceps"
  ],
  "fotos": [
   "Decline_Push-Up/0.jpg",
   "Decline_Push-Up/1.jpg"
  ],
  "instrucoesOriginais": [
   "Lie on the floor face down and place your hands about 36 inches apart while holding your torso up at arms length. Move your feet up to a box or bench. This will be your starting position.",
   "Next, lower yourself downward until your chest almost touches the floor as you inhale.",
   "Now breathe out and press your upper body back up to the starting position while squeezing your chest.",
   "After a brief pause at the top contracted position, you can begin to lower yourself downward again for as many repetitions as needed."
  ]
 },
 {
  "id": "Dips_-_Triceps_Version",
  "nome": "Mergulho nas paralelas",
  "aliases": [
   "Dips - Triceps Version"
  ],
  "grupo": "empurrada",
  "nivel": "iniciante",
  "equipamento": "paralelas",
  "musculos": [
   "tríceps",
   "peitoral",
   "ombros"
  ],
  "fotos": [
   "Dips_-_Triceps_Version/0.jpg",
   "Dips_-_Triceps_Version/1.jpg"
  ],
  "instrucoesOriginais": [
   "To get into the starting position, hold your body at arm's length with your arms nearly locked above the bars.",
   "Now, inhale and slowly lower yourself downward. Your torso should remain upright and your elbows should stay close to your body. This helps to better focus on tricep involvement. Lower yourself until there is a 90 degree angle formed between the upper arm and forearm.",
   "Then, exhale and push your torso back up using your triceps to bring your body back to the starting position.",
   "Repeat the movement for the prescribed amount of repetitions."
  ]
 },
 {
  "id": "Dynamic_Back_Stretch",
  "nome": "Alongamento dinâmico de costas",
  "aliases": [
   "Dynamic Back Stretch"
  ],
  "grupo": "mobilidade",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "dorsais"
  ],
  "fotos": [
   "Dynamic_Back_Stretch/0.jpg",
   "Dynamic_Back_Stretch/1.jpg"
  ],
  "instrucoesOriginais": [
   "Stand with your feet shoulder width apart. This will be your starting position.",
   "Keeping your arms straight, swing them straight up in front of you 5-10 times, increasing the range of motion each time until your arms are above your head."
  ]
 },
 {
  "id": "Dynamic_Chest_Stretch",
  "nome": "Alongamento dinâmico de peitoral",
  "aliases": [
   "Dynamic Chest Stretch"
  ],
  "grupo": "mobilidade",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "peitoral",
   "costas médias"
  ],
  "fotos": [
   "Dynamic_Chest_Stretch/0.jpg",
   "Dynamic_Chest_Stretch/1.jpg"
  ],
  "instrucoesOriginais": [
   "Stand with your hands together, arms extended directly in front of you. This will be your starting position.",
   "Keeping your arms straight, quickly move your arms back as far as possible and back in again, similar to an exaggerated clapping motion. Repeat 5-10 times, increasing speed as you do so."
  ]
 },
 {
  "id": "Elbow_Circles",
  "nome": "Círculos de cotovelos",
  "aliases": [
   "Elbow Circles"
  ],
  "grupo": "mobilidade",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "ombros",
   "trapézio"
  ],
  "fotos": [
   "Elbow_Circles/0.jpg",
   "Elbow_Circles/1.jpg"
  ],
  "instrucoesOriginais": [
   "Sit or stand with your feet slightly apart.",
   "Place your hands on your shoulders with your elbows at shoulder level and pointing out.",
   "Slowly make a circle with your elbows. Breathe out as you start the circle and breathe in as you complete the circle."
  ]
 },
 {
  "id": "Elbow_to_Knee",
  "nome": "Cotovelo ao joelho",
  "aliases": [
   "Elbow to Knee"
  ],
  "grupo": "core",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "abdômen"
  ],
  "fotos": [
   "Elbow_to_Knee/0.jpg",
   "Elbow_to_Knee/1.jpg"
  ],
  "instrucoesOriginais": [
   "Lie on the floor, crossing your right leg across your bent left knee. Clasp your hands behind your head, beginning with your shoulder blades on the ground. This will be your starting position.",
   "Perform the motion by flexing the spine and rotating your torso to bring the left elbow to the right knee.",
   "Return to the starting position and repeat the movement for the desired number of repetitions before switching sides."
  ]
 },
 {
  "id": "Elbows_Back",
  "nome": "Mobilidade de peitoral",
  "aliases": [
   "Elbows Back"
  ],
  "grupo": "mobilidade",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "peitoral",
   "ombros"
  ],
  "fotos": [
   "Elbows_Back/0.jpg",
   "Elbows_Back/1.jpg"
  ],
  "instrucoesOriginais": [
   "Stand up straight.",
   "Place both hands on your lower back, fingers pointing downward and elbows out.",
   "Then gently pull your elbows back aiming to touch them together."
  ]
 },
 {
  "id": "Fast_Skipping",
  "nome": "Corrida estacionária",
  "aliases": [
   "Fast Skipping"
  ],
  "grupo": "pernas",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "quadríceps",
   "abdutores",
   "adutores",
   "panturrilhas",
   "glúteos",
   "posteriores da coxa"
  ],
  "fotos": [
   "Fast_Skipping/0.jpg",
   "Fast_Skipping/1.jpg"
  ],
  "instrucoesOriginais": [
   "Start in a relaxed position with one leg slightly forward. This will be your starting position.",
   "Skip by executing a step-hop pattern of right-right-step to left-left-step, and so on, alternating back and forth.",
   "Perform fast skips by maintaining close contact with the ground and reduce air time, moving as quickly as possible."
  ]
 },
 {
  "id": "Flat_Bench_Leg_Pull-In",
  "nome": "Recolhimento de pernas no banco",
  "aliases": [
   "Flat Bench Leg Pull-In"
  ],
  "grupo": "core",
  "nivel": "iniciante",
  "equipamento": "banco",
  "musculos": [
   "abdômen"
  ],
  "fotos": [
   "Flat_Bench_Leg_Pull-In/0.jpg",
   "Flat_Bench_Leg_Pull-In/1.jpg"
  ],
  "instrucoesOriginais": [
   "Lie on an exercise mat or a flat bench with your legs off the end.",
   "Place your hands either under your glutes with your palms down or by the sides holding on to the bench (or with palms down by the side on an exercise mat). Also extend your legs straight out. This will be your starting position.",
   "Bend your knees and pull your upper thighs into your midsection as you breathe out. Continue this movement until your knees are near your chest. Hold the contracted position for a second.",
   "As you breathe in, slowly return to the starting position.",
   "Repeat for the recommended amount of repetitions."
  ]
 },
 {
  "id": "Flat_Bench_Lying_Leg_Raise",
  "nome": "Elevação de pernas no banco",
  "aliases": [
   "Flat Bench Lying Leg Raise"
  ],
  "grupo": "core",
  "nivel": "iniciante",
  "equipamento": "banco",
  "musculos": [
   "abdômen"
  ],
  "fotos": [
   "Flat_Bench_Lying_Leg_Raise/0.jpg",
   "Flat_Bench_Lying_Leg_Raise/1.jpg"
  ],
  "instrucoesOriginais": [
   "Lie with your back flat on a bench and your legs extended in front of you off the end.",
   "Place your hands either under your glutes with your palms down or by the sides holding on to the bench. This will be your starting position.",
   "As you keep your legs extended, straight as possible with your knees slightly bent but locked raise your legs until they make a 90-degree angle with the floor. Exhale as you perform this portion of the movement and hold the contraction at the top for a second.",
   "Now, as you inhale, slowly lower your legs back down to the starting position."
  ]
 },
 {
  "id": "Flutter_Kicks",
  "nome": "Tesoura vertical",
  "aliases": [
   "Flutter Kicks"
  ],
  "grupo": "core",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "glúteos",
   "posteriores da coxa"
  ],
  "fotos": [
   "Flutter_Kicks/0.jpg",
   "Flutter_Kicks/1.jpg"
  ],
  "instrucoesOriginais": [
   "On a flat bench lie facedown with the hips on the edge of the bench, the legs straight with toes high off the floor and with the arms on top of the bench holding on to the front edge.",
   "Squeeze your glutes and hamstrings and straighten the legs until they are level with the hips. This will be your starting position.",
   "Start the movement by lifting the left leg higher than the right leg.",
   "Then lower the left leg as you lift the right leg.",
   "Continue alternating in this manner (as though you are doing a flutter kick in water) until you have done the recommended amount of repetitions for each leg. Make sure that you keep a controlled movement at all times. Tip: You will breathe normally as you perform this movement."
  ]
 },
 {
  "id": "Freehand_Jump_Squat",
  "nome": "Agachamento com salto",
  "aliases": [
   "Freehand Jump Squat"
  ],
  "grupo": "pernas",
  "nivel": "intermediário",
  "equipamento": "nenhum",
  "musculos": [
   "quadríceps",
   "panturrilhas",
   "glúteos",
   "posteriores da coxa"
  ],
  "fotos": [
   "Freehand_Jump_Squat/0.jpg",
   "Freehand_Jump_Squat/1.jpg"
  ],
  "instrucoesOriginais": [
   "Cross your arms over your chest.",
   "With your head up and your back straight, position your feet at shoulder width.",
   "Keeping your back straight and chest up, squat down as you inhale until your upper thighs are parallel, or lower, to the floor.",
   "Now pressing mainly with the ball of your feet, jump straight up in the air as high as possible, using the thighs like springs. Exhale during this portion of the movement.",
   "When you touch the floor again, immediately squat down and jump again.",
   "Repeat for the recommended amount of repetitions."
  ]
 },
 {
  "id": "Frog_Hops",
  "nome": "Saltos de sapo",
  "aliases": [
   "Frog Hops"
  ],
  "grupo": "mobilidade",
  "nivel": "intermediário",
  "equipamento": "nenhum",
  "musculos": [
   "quadríceps",
   "panturrilhas",
   "glúteos",
   "posteriores da coxa"
  ],
  "fotos": [
   "Frog_Hops/0.jpg",
   "Frog_Hops/1.jpg"
  ],
  "instrucoesOriginais": [
   "Stand with your hands behind your head, and squat down keeping your torso upright and your head up. This will be your starting position.",
   "Jump forward several feet, avoiding jumping unnecessarily high. As your feet contact the ground, absorb the impact through your legs, and jump again. Repeat this action 5-10 times."
  ]
 },
 {
  "id": "Frog_Sit-Ups",
  "nome": "Abdominal sapo",
  "aliases": [
   "Frog Sit-Ups"
  ],
  "grupo": "core",
  "nivel": "intermediário",
  "equipamento": "nenhum",
  "musculos": [
   "abdômen"
  ],
  "fotos": [
   "Frog_Sit-Ups/0.jpg",
   "Frog_Sit-Ups/1.jpg"
  ],
  "instrucoesOriginais": [
   "Lie with your back flat on the floor (or exercise mat) and your legs extended in front of you.",
   "Now bend at the knees and place your outer thighs by the floor (or mat) as you make the soles of your feet touch each other.",
   "Now try pushing both soles and bringing them up as near you as possible while you keep the outer thighs on the floor (or at least almost touching it). Tip: In this position your legs should create a diamond shape.",
   "Now, cross your arms in front of you by touching the opposite shoulders. This will be your starting position.",
   "As you exhale flatten your lower back to the floor while curling the torso upwards. Tip: This will be like performing the first 1/4 movement of a sit up. Hold at the top position for a second.",
   "As you inhale, slowly lower back to the starting position.",
   "Repeat for the recommended amount of repetitions."
  ]
 },
 {
  "id": "Front_Leg_Raises",
  "nome": "Elevação frontal de perna",
  "aliases": [
   "Front Leg Raises"
  ],
  "grupo": "mobilidade",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "posteriores da coxa"
  ],
  "fotos": [
   "Front_Leg_Raises/0.jpg",
   "Front_Leg_Raises/1.jpg"
  ],
  "instrucoesOriginais": [
   "Stand next to a chair or other support, holding on with one hand.",
   "Swing your leg forward, keeping the leg straight. Continue with a downward swing, bringing the leg as far back as your flexibility allows. Repeat 5-10 times, and then switch legs."
  ]
 },
 {
  "id": "Glute_Kickback",
  "nome": "Extensão de quadril em quatro apoios",
  "aliases": [
   "Glute Kickback"
  ],
  "grupo": "pernas",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "glúteos",
   "posteriores da coxa"
  ],
  "fotos": [
   "Glute_Kickback/0.jpg",
   "Glute_Kickback/1.jpg"
  ],
  "instrucoesOriginais": [
   "Kneel on the floor or an exercise mat and bend at the waist with your arms extended in front of you (perpendicular to the torso) in order to get into a kneeling push-up position but with the arms spaced at shoulder width. Your head should be looking forward and the bend of the knees should create a 90-degree angle between the hamstrings and the calves. This will be your starting position.",
   "As you exhale, lift up your right leg until the hamstrings are in line with the back while maintaining the 90-degree angle bend. Contract the glutes throughout this movement and hold the contraction at the top for a second. Tip: At the end of the movement the upper leg should be parallel to the floor while the calf should be perpendicular to it.",
   "Go back to the initial position as you inhale and now repeat with the left leg.",
   "Continue to alternate legs until all of the recommended repetitions have been performed."
  ]
 },
 {
  "id": "Gorilla_Chin_Crunch",
  "nome": "Barra supinada com abdominal",
  "aliases": [
   "Gorilla Chin/Crunch"
  ],
  "grupo": "core",
  "nivel": "intermediário",
  "equipamento": "barra",
  "musculos": [
   "abdômen",
   "bíceps",
   "dorsais"
  ],
  "fotos": [
   "Gorilla_Chin_Crunch/0.jpg",
   "Gorilla_Chin_Crunch/1.jpg"
  ],
  "instrucoesOriginais": [
   "Hang from a chin-up bar using an underhand grip (palms facing you) that is slightly wider than shoulder width.",
   "Now bend your knees at a 90 degree angle so that the calves are parallel to the floor while the thighs remain perpendicular to it. This will be your starting position.",
   "As you exhale, pull yourself up while crunching your knees up at the same time until your knees are at chest level. You will stop going up as soon as your nose is at the same level as the bar. Tip: When you get to this point you should also be finishing the crunch at the same time.",
   "Slowly start to inhale as you return to the starting position.",
   "Repeat for the recommended amount of repetitions."
  ]
 },
 {
  "id": "Groiners",
  "nome": "Mobilidade dinâmica de quadril",
  "aliases": [
   "Groiners"
  ],
  "grupo": "mobilidade",
  "nivel": "intermediário",
  "equipamento": "nenhum",
  "musculos": [
   "adutores"
  ],
  "fotos": [
   "Groiners/0.jpg",
   "Groiners/1.jpg"
  ],
  "instrucoesOriginais": [
   "Begin in a pushup position on the floor. This will be your starting position.",
   "Using both legs, jump forward landing with your feet next to your hands. Keep your head up as you do so.",
   "Return to the starting position and immediately repeat the movement, continuing for 10-20 repetitions."
  ]
 },
 {
  "id": "Handstand_Push-Ups",
  "nome": "Flexão em parada de mão",
  "aliases": [
   "Handstand Push-Ups"
  ],
  "grupo": "empurrada",
  "nivel": "avançado",
  "equipamento": "parede",
  "musculos": [
   "ombros",
   "tríceps"
  ],
  "fotos": [
   "Handstand_Push-Ups/0.jpg",
   "Handstand_Push-Ups/1.jpg"
  ],
  "instrucoesOriginais": [
   "With your back to the wall bend at the waist and place both hands on the floor at shoulder width.",
   "Kick yourself up against the wall with your arms straight. Your body should be upside down with the arms and legs fully extended. Keep your whole body as straight as possible. Tip: If doing this for the first time, have a spotter help you. Also, make sure that you keep facing the wall with your head, rather than looking down.",
   "Slowly lower yourself to the ground as you inhale until your head almost touches the floor. Tip: It is of utmost importance that you come down slow in order to avoid head injury.",
   "Push yourself back up slowly as you exhale until your elbows are nearly locked.",
   "Repeat for the recommended amount of repetitions."
  ]
 },
 {
  "id": "Hanging_Leg_Raise",
  "nome": "Elevação de pernas na barra",
  "aliases": [
   "Hanging Leg Raise"
  ],
  "grupo": "core",
  "nivel": "avançado",
  "equipamento": "barra",
  "musculos": [
   "abdômen"
  ],
  "fotos": [
   "Hanging_Leg_Raise/0.jpg",
   "Hanging_Leg_Raise/1.jpg"
  ],
  "instrucoesOriginais": [
   "Hang from a chin-up bar with both arms extended at arms length in top of you using either a wide grip or a medium grip. The legs should be straight down with the pelvis rolled slightly backwards. This will be your starting position.",
   "Raise your legs until the torso makes a 90-degree angle with the legs. Exhale as you perform this movement and hold the contraction for a second or so.",
   "Go back slowly to the starting position as you breathe in.",
   "Repeat for the recommended amount of repetitions."
  ]
 },
 {
  "id": "Hanging_Pike",
  "nome": "Elevação de pernas estendidas na barra",
  "aliases": [
   "Hanging Pike"
  ],
  "grupo": "core",
  "nivel": "avançado",
  "equipamento": "barra",
  "musculos": [
   "abdômen"
  ],
  "fotos": [
   "Hanging_Pike/0.jpg",
   "Hanging_Pike/1.jpg"
  ],
  "instrucoesOriginais": [
   "Hang from a chin-up bar with your legs and feet together using an overhand grip (palms facing away from you) that is slightly wider than shoulder width. Tip: You may use wrist wraps in order to facilitate holding on to the bar.",
   "Now bend your knees at a 90 degree angle and bring the upper legs forward so that the calves are perpendicular to the floor while the thighs remain parallel to it. This will be your starting position.",
   "Pull your legs up as you exhale until you almost touch your shins with the bar above you. Tip: Try to straighten your legs as much as possible while at the top.",
   "Lower your legs as slowly as possible until you reach the starting position. Tip: Avoid swinging and using momentum at all times.",
   "Repeat for the recommended amount of repetitions."
  ]
 },
 {
  "id": "Hip_Circles_prone",
  "nome": "Círculos de quadril deitado",
  "aliases": [
   "Hip Circles (prone)"
  ],
  "grupo": "mobilidade",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "abdutores",
   "adutores"
  ],
  "fotos": [
   "Hip_Circles_prone/0.jpg",
   "Hip_Circles_prone/1.jpg"
  ],
  "instrucoesOriginais": [
   "Position yourself on your hands and knees on the ground. Maintaining good posture, raise one bent knee off of the ground. This will be your starting position.",
   "Keeping the knee in a bent position, rotate the femur in an arc, attempting to make a big circle with your knee.",
   "Perform this slowly for a number of repetitions, and repeat on the other side."
  ]
 },
 {
  "id": "Hug_Knees_To_Chest",
  "nome": "Joelhos ao peito",
  "aliases": [
   "Hug Knees To Chest"
  ],
  "grupo": "mobilidade",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "lombar",
   "glúteos"
  ],
  "fotos": [
   "Hug_Knees_To_Chest/0.jpg",
   "Hug_Knees_To_Chest/1.jpg"
  ],
  "instrucoesOriginais": [
   "Lie down on your back and pull both knees up to your chest.",
   "Hold your arms under the knees, not over (that would put to much pressure on your knee joints).",
   "Slowly pull the knees toward your shoulders. This also stretches your buttocks muscles."
  ]
 },
 {
  "id": "Inchworm",
  "nome": "Caminhada das mãos",
  "aliases": [
   "Inchworm"
  ],
  "grupo": "mobilidade",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "posteriores da coxa"
  ],
  "fotos": [
   "Inchworm/0.jpg",
   "Inchworm/1.jpg"
  ],
  "instrucoesOriginais": [
   "Stand with your feet close together. Keeping your legs straight, stretch down and put your hands on the floor directly in front of you. This will be your starting position.",
   "Begin by walking your hands forward slowly, alternating your left and your right. As you do so, bend only at the hip, keeping your legs straight.",
   "Keep going until your body is parallel to the ground in a pushup position.",
   "Now, keep your hands in place and slowly take short steps with your feet, moving only a few inches at a time.",
   "Continue walking until your feet are by hour hands, keeping your legs straight as you do so."
  ]
 },
 {
  "id": "Incline_Push-Up",
  "nome": "Flexão inclinada",
  "aliases": [
   "Incline Push-Up"
  ],
  "grupo": "empurrada",
  "nivel": "iniciante",
  "equipamento": "banco",
  "musculos": [
   "peitoral",
   "ombros",
   "tríceps"
  ],
  "fotos": [
   "Incline_Push-Up/0.jpg",
   "Incline_Push-Up/1.jpg"
  ],
  "instrucoesOriginais": [
   "Stand facing bench or sturdy elevated platform. Place hands on edge of bench or platform, slightly wider than shoulder width.",
   "Position forefoot back from bench or platform with arms and body straight. Arms should be perpendicular to body. Keeping body straight, lower chest to edge of box or platform by bending arms.",
   "Push body up until arms are extended. Repeat."
  ]
 },
 {
  "id": "Incline_Push-Up_Close-Grip",
  "nome": "Flexão inclinada fechada",
  "aliases": [
   "Incline Push-Up Close-Grip"
  ],
  "grupo": "empurrada",
  "nivel": "iniciante",
  "equipamento": "banco",
  "musculos": [
   "tríceps",
   "peitoral",
   "ombros"
  ],
  "fotos": [
   "Incline_Push-Up_Close-Grip/0.jpg",
   "Incline_Push-Up_Close-Grip/1.jpg"
  ],
  "instrucoesOriginais": [
   "Stand facing a Smith machine bar or sturdy elevated platform at an appropriate height.",
   "Place your hands next to one another on the bar.",
   "Position your feet back from the bar with arms and body straight. This will be your starting position.",
   "Keeping your body straight, lower your chest to the bar by bending the arms.",
   "Return to the starting position by extending the elbows, pressing yourself back up."
  ]
 },
 {
  "id": "Incline_Push-Up_Wide",
  "nome": "Flexão inclinada aberta",
  "aliases": [
   "Incline Push-Up Wide"
  ],
  "grupo": "empurrada",
  "nivel": "iniciante",
  "equipamento": "banco",
  "musculos": [
   "peitoral",
   "abdômen",
   "ombros",
   "tríceps"
  ],
  "fotos": [
   "Incline_Push-Up_Wide/0.jpg",
   "Incline_Push-Up_Wide/1.jpg"
  ],
  "instrucoesOriginais": [
   "Stand facing a Smith machine bar or sturdy elevated platform at an appropriate height.",
   "Place your hands on the bar, with your hands wider than shoulder width.",
   "Position your feet back from the bar with arms and body straight. Your arms should be perpendicular to the body. This will be your starting position.",
   "Keeping your body straight, lower your chest to the bar by bending the arms.",
   "Return to the starting position by extending the elbows, pressing yourself back up."
  ]
 },
 {
  "id": "Jackknife_Sit-Up",
  "nome": "Abdominal canivete",
  "aliases": [
   "Jackknife Sit-Up"
  ],
  "grupo": "core",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "abdômen"
  ],
  "fotos": [
   "Jackknife_Sit-Up/0.jpg",
   "Jackknife_Sit-Up/1.jpg"
  ],
  "instrucoesOriginais": [
   "Lie flat on the floor (or exercise mat) on your back with your arms extended straight back behind your head and your legs extended also. This will be your starting position.",
   "As you exhale, bend at the waist while simultaneously raising your legs and arms to meet in a jackknife position. Tip: The legs should be extended and lifted at approximately a 35-45 degree angle from the floor and the arms should be extended and parallel to your legs. The upper torso should be off the floor.",
   "While inhaling, lower your arms and legs back to the starting position.",
   "Repeat for the recommended amount of repetitions."
  ]
 },
 {
  "id": "Kneeling_Forearm_Stretch",
  "nome": "Alongamento de antebraços",
  "aliases": [
   "Kneeling Forearm Stretch"
  ],
  "grupo": "mobilidade",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "antebraços"
  ],
  "fotos": [
   "Kneeling_Forearm_Stretch/0.jpg",
   "Kneeling_Forearm_Stretch/1.jpg"
  ],
  "instrucoesOriginais": [
   "Start by kneeling on a mat with your palms flat and your fingers pointing back toward your knees.",
   "Slowly lean back keeping your palms flat on the floor until you feel a stretch in your wrists and forearms. Hold for 20-30 seconds."
  ]
 },
 {
  "id": "Kneeling_Hip_Flexor",
  "nome": "Alongamento de flexores do quadril",
  "aliases": [
   "Kneeling Hip Flexor"
  ],
  "grupo": "mobilidade",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "quadríceps",
   "quadríceps"
  ],
  "fotos": [
   "Kneeling_Hip_Flexor/0.jpg",
   "Kneeling_Hip_Flexor/1.jpg"
  ],
  "instrucoesOriginais": [
   "Kneel on a mat and bring your right knee up so the bottom of your foot is on the floor and extend your left leg out behind you so the top of your foot is on the floor.",
   "Shift your weight forward until you feel a stretch in your hip. Hold for 15 seconds, then repeat for your other side."
  ]
 },
 {
  "id": "Lateral_Bound",
  "nome": "Salto lateral",
  "aliases": [
   "Lateral Bound"
  ],
  "grupo": "pernas",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "adutores",
   "abdutores",
   "panturrilhas",
   "glúteos",
   "posteriores da coxa",
   "quadríceps"
  ],
  "fotos": [
   "Lateral_Bound/0.jpg",
   "Lateral_Bound/1.jpg"
  ],
  "instrucoesOriginais": [
   "Assume a half squat position facing 90 degrees from your direction of travel. This will be your starting position.",
   "Allow your lead leg to do a countermovement inward as you shift your weight to the outside leg.",
   "Immediately push off and extend, attempting to bound to the side as far as possible.",
   "Upon landing, immediately push off in the opposite direction, returning to your original start position.",
   "Continue back and forth for several repetitions."
  ]
 },
 {
  "id": "Leg_Pull-In",
  "nome": "Recolhimento de pernas",
  "aliases": [
   "Leg Pull-In"
  ],
  "grupo": "core",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "abdômen"
  ],
  "fotos": [
   "Leg_Pull-In/0.jpg",
   "Leg_Pull-In/1.jpg"
  ],
  "instrucoesOriginais": [
   "Lie on an exercise mat with your legs extended and your hands either palms facing down next to you or under your glutes. Tip: My preference is with the hands next to me. This will be your starting position.",
   "Bend your knees and pull your upper thighs into your midsection as you breathe out. Continue the motion until your knees are around chest level. Contract your abs as you execute this movement and hold for a second at the top. Tip: As you perform the motion, the lower legs (calves) should always remain parallel to the floor.",
   "Return to the starting position as you inhale.",
   "Repeat for the recommended amount of repetitions."
  ]
 },
 {
  "id": "Lower_Back_Curl",
  "nome": "Abdominal com retroversão",
  "aliases": [
   "Lower Back Curl"
  ],
  "grupo": "mobilidade",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "abdômen"
  ],
  "fotos": [
   "Lower_Back_Curl/0.jpg",
   "Lower_Back_Curl/1.jpg"
  ],
  "instrucoesOriginais": [
   "Lie on your stomach with your arms out to your sides. This will be your starting position.",
   "Using your lower back muscles, extend your spine lifting your chest off of the ground. Do not use your arms to push yourself up. Keep your head up during the movement. Repeat for 10-20 repetitions."
  ]
 },
 {
  "id": "Mountain_Climbers",
  "nome": "Escalador",
  "aliases": [
   "Mountain Climbers"
  ],
  "grupo": "pernas",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "quadríceps",
   "peitoral",
   "posteriores da coxa",
   "ombros"
  ],
  "fotos": [
   "Mountain_Climbers/0.jpg",
   "Mountain_Climbers/1.jpg"
  ],
  "instrucoesOriginais": [
   "Begin in a pushup position, with your weight supported by your hands and toes. Flexing the knee and hip, bring one leg until the knee is approximately under the hip. This will be your starting position.",
   "Explosively reverse the positions of your legs, extending the bent leg until the leg is straight and supported by the toe, and bringing the other foot up with the hip and knee flexed. Repeat in an alternating fashion for 20-30 seconds."
  ]
 },
 {
  "id": "Oblique_Crunches_-_On_The_Floor",
  "nome": "Abdominal oblíquo no chão",
  "aliases": [
   "Oblique Crunches - On The Floor"
  ],
  "grupo": "core",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "abdômen"
  ],
  "fotos": [
   "Oblique_Crunches_-_On_The_Floor/0.jpg",
   "Oblique_Crunches_-_On_The_Floor/1.jpg"
  ],
  "instrucoesOriginais": [
   "Start out by lying on your right side with your legs lying on top of each other. Make sure your knees are bent a little bit.",
   "Place your left hand behind your head.",
   "Once you are in this set position, begin by moving your left elbow up as you would perform a normal crunch except this time the main emphasis is on your obliques.",
   "Crunch as high as you can, hold the contraction for a second and then slowly drop back down into the starting position.",
   "Remember to breathe in during the eccentric (lowering) part of the exercise and to breathe out during the concentric (elevation) part of the exercise."
  ]
 },
 {
  "id": "One_Knee_To_Chest",
  "nome": "Um joelho ao peito",
  "aliases": [
   "One Knee To Chest"
  ],
  "grupo": "mobilidade",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "glúteos",
   "posteriores da coxa",
   "lombar"
  ],
  "fotos": [
   "One_Knee_To_Chest/0.jpg",
   "One_Knee_To_Chest/1.jpg"
  ],
  "instrucoesOriginais": [
   "Start off by lying on the floor.",
   "Extend one leg straight and pull the other knee to your chest. Hold under the knee joint to protect the kneecap.",
   "Gently tug that knee toward your nose.",
   "Switch sides. This stretches the buttocks and lower back of the bent leg and the hip flexor of the straight leg."
  ]
 },
 {
  "id": "Plank",
  "nome": "Prancha",
  "aliases": [
   "Plank"
  ],
  "grupo": "core",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "abdômen"
  ],
  "fotos": [
   "Plank/0.jpg",
   "Plank/1.jpg"
  ],
  "instrucoesOriginais": [
   "Get into a prone position on the floor, supporting your weight on your toes and your forearms. Your arms are bent and directly below the shoulder.",
   "Keep your body straight at all times, and hold this position as long as possible. To increase difficulty, an arm or leg can be raised."
  ]
 },
 {
  "id": "Plyo_Push-up",
  "nome": "Flexão pliométrica",
  "aliases": [
   "Plyo Push-up"
  ],
  "grupo": "empurrada",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "peitoral",
   "ombros",
   "tríceps"
  ],
  "fotos": [
   "Plyo_Push-up/0.jpg",
   "Plyo_Push-up/1.jpg"
  ],
  "instrucoesOriginais": [
   "Move into a prone position on the floor, supporting your weight on your hands and toes.",
   "Your arms should be fully extended with the hands around shoulder width. Keep your body straight throughout the movement. This will be your starting position.",
   "Descend by flexing at the elbow, lowering your chest towards the ground.",
   "At the bottom, reverse the motion by pushing yourself up through elbow extension as quickly as possible. Attempt to push your upper body up until your hands leave the ground.",
   "Return to the starting position and repeat the exercise.",
   "For added difficulty, add claps into the movement while you are air borne."
  ]
 },
 {
  "id": "Pullups",
  "nome": "Barra fixa pronada",
  "aliases": [
   "Pullups"
  ],
  "grupo": "puxada",
  "nivel": "iniciante",
  "equipamento": "barra",
  "musculos": [
   "dorsais",
   "bíceps",
   "costas médias"
  ],
  "fotos": [
   "Pullups/0.jpg",
   "Pullups/1.jpg"
  ],
  "instrucoesOriginais": [
   "Grab the pull-up bar with the palms facing forward using the prescribed grip. Note on grips: For a wide grip, your hands need to be spaced out at a distance wider than your shoulder width. For a medium grip, your hands need to be spaced out at a distance equal to your shoulder width and for a close grip at a distance smaller than your shoulder width.",
   "As you have both arms extended in front of you holding the bar at the chosen grip width, bring your torso back around 30 degrees or so while creating a curvature on your lower back and sticking your chest out. This is your starting position.",
   "Pull your torso up until the bar touches your upper chest by drawing the shoulders and the upper arms down and back. Exhale as you perform this portion of the movement. Tip: Concentrate on squeezing the back muscles once you reach the full contracted position. The upper torso should remain stationary as it moves through space and only the arms should move. The forearms should do no other work other than hold the bar.",
   "After a second on the contracted position, start to inhale and slowly lower your torso back to the starting position when your arms are fully extended and the lats are fully stretched.",
   "Repeat this motion for the prescribed amount of repetitions."
  ]
 },
 {
  "id": "Push-Up_Wide",
  "nome": "Flexão aberta",
  "aliases": [
   "Push-Up Wide"
  ],
  "grupo": "empurrada",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "peitoral",
   "abdômen",
   "ombros",
   "tríceps"
  ],
  "fotos": [
   "Push-Up_Wide/0.jpg",
   "Push-Up_Wide/1.jpg"
  ],
  "instrucoesOriginais": [
   "With your hands wide apart, support your body on your toes and hands in a plank position. Your elbows should be extended and your body straight. Do not allow your hips to sag. This will be your starting position.",
   "To begin, allow the elbows to flex, lowering your chest to the floor as you inhale.",
   "Using your pectoral muscles, press your upper body back up to the starting position by extending the elbows. Exhale as you perform this step.",
   "After pausing at the contracted position, repeat the movement for the prescribed amount of repetitions."
  ]
 },
 {
  "id": "Push-Ups_-_Close_Triceps_Position",
  "nome": "Flexão fechada",
  "aliases": [
   "Push-Ups - Close Triceps Position"
  ],
  "grupo": "empurrada",
  "nivel": "intermediário",
  "equipamento": "nenhum",
  "musculos": [
   "tríceps",
   "peitoral",
   "ombros"
  ],
  "fotos": [
   "Push-Ups_-_Close_Triceps_Position/0.jpg",
   "Push-Ups_-_Close_Triceps_Position/1.jpg"
  ],
  "instrucoesOriginais": [
   "Lie on the floor face down and place your hands closer than shoulder width for a close hand position. Make sure that you are holding your torso up at arms' length.",
   "Lower yourself until your chest almost touches the floor as you inhale.",
   "Using your triceps and some of your pectoral muscles, press your upper body back up to the starting position and squeeze your chest. Breathe out as you perform this step.",
   "After a second pause at the contracted position, repeat the movement for the prescribed amount of repetitions."
  ]
 },
 {
  "id": "Push_Up_to_Side_Plank",
  "nome": "Flexão com prancha lateral",
  "aliases": [
   "Push Up to Side Plank"
  ],
  "grupo": "empurrada",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "peitoral",
   "abdômen",
   "ombros",
   "tríceps"
  ],
  "fotos": [
   "Push_Up_to_Side_Plank/0.jpg",
   "Push_Up_to_Side_Plank/1.jpg"
  ],
  "instrucoesOriginais": [
   "Get into pushup position on the toes with your hands just outside of shoulder width.",
   "Perform a pushup by allowing the elbows to flex. As you descend, keep your body straight.",
   "Do one pushup and as you come up, shift your weight on the left side of the body, twist to the side while bringing the right arm up towards the ceiling in a side plank.",
   "Lower the arm back to the floor for another pushup and then twist to the other side.",
   "Repeat the series, alternating each side, for 10 or more reps."
  ]
 },
 {
  "id": "Pushups",
  "nome": "Flexão de braço",
  "aliases": [
   "Pushups"
  ],
  "grupo": "empurrada",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "peitoral",
   "ombros",
   "tríceps"
  ],
  "fotos": [
   "Pushups/0.jpg",
   "Pushups/1.jpg"
  ],
  "instrucoesOriginais": [
   "Lie on the floor face down and place your hands about 36 inches apart while holding your torso up at arms length.",
   "Next, lower yourself downward until your chest almost touches the floor as you inhale.",
   "Now breathe out and press your upper body back up to the starting position while squeezing your chest.",
   "After a brief pause at the top contracted position, you can begin to lower yourself downward again for as many repetitions as needed."
  ]
 },
 {
  "id": "Rear_Leg_Raises",
  "nome": "Elevação posterior de perna",
  "aliases": [
   "Rear Leg Raises"
  ],
  "grupo": "mobilidade",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "quadríceps"
  ],
  "fotos": [
   "Rear_Leg_Raises/0.jpg",
   "Rear_Leg_Raises/1.jpg"
  ],
  "instrucoesOriginais": [
   "Place yourself on your hands knees on an exercise mat. Your head should be looking forward and the bend of the knees should create a 90-degree angle between the hamstrings and the calves. This will be your starting position.",
   "Extend one leg up and behind you. The knee and hip should both extend. Repeat for 5-10 repetitions, and then switch sides."
  ]
 },
 {
  "id": "Reverse_Crunch",
  "nome": "Abdominal reverso",
  "aliases": [
   "Reverse Crunch"
  ],
  "grupo": "core",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "abdômen"
  ],
  "fotos": [
   "Reverse_Crunch/0.jpg",
   "Reverse_Crunch/1.jpg"
  ],
  "instrucoesOriginais": [
   "Lie down on the floor with your legs fully extended and arms to the side of your torso with the palms on the floor. Your arms should be stationary for the entire exercise.",
   "Move your legs up so that your thighs are perpendicular to the floor and feet are together and parallel to the floor. This is the starting position.",
   "While inhaling, move your legs towards the torso as you roll your pelvis backwards and you raise your hips off the floor. At the end of this movement your knees will be touching your chest.",
   "Hold the contraction for a second and move your legs back to the starting position while exhaling.",
   "Repeat for the recommended amount of repetitions."
  ]
 },
 {
  "id": "Runners_Stretch",
  "nome": "Alongamento do corredor",
  "aliases": [
   "Runner's Stretch"
  ],
  "grupo": "mobilidade",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "posteriores da coxa",
   "panturrilhas"
  ],
  "fotos": [
   "Runners_Stretch/0.jpg",
   "Runners_Stretch/1.jpg"
  ],
  "instrucoesOriginais": [
   "It's easiest to get into this stretch if you start standing up, put one leg behind you, and slowly lower your torso down to the floor.",
   "Keep the front heel on the floor (if it lifts up, scoot your other leg further back).",
   "Place your hands on either side of your front leg. To get more out of this stretch, push your butt up toward the ceiling, and then gradually lower it back toward the floor. You'll Stretch the hip flexor of the back leg and the hamstring and buttocks of the front."
  ]
 },
 {
  "id": "Russian_Twist",
  "nome": "Rotação russa",
  "aliases": [
   "Russian Twist"
  ],
  "grupo": "core",
  "nivel": "intermediário",
  "equipamento": "nenhum",
  "musculos": [
   "abdômen",
   "lombar"
  ],
  "fotos": [
   "Russian_Twist/0.jpg",
   "Russian_Twist/1.jpg"
  ],
  "instrucoesOriginais": [
   "Lie down on the floor placing your feet either under something that will not move or by having a partner hold them. Your legs should be bent at the knees.",
   "Elevate your upper body so that it creates an imaginary V-shape with your thighs. Your arms should be fully extended in front of you perpendicular to your torso and with the hands clasped. This is the starting position.",
   "Twist your torso to the right side until your arms are parallel with the floor while breathing out.",
   "Hold the contraction for a second and move back to the starting position while breathing out. Now move to the opposite side performing the same techniques you applied to the right side.",
   "Repeat for the recommended amount of repetitions."
  ]
 },
 {
  "id": "Scapular_Pull-Up",
  "nome": "Barra escapular",
  "aliases": [
   "Scapular Pull-Up"
  ],
  "grupo": "puxada",
  "nivel": "iniciante",
  "equipamento": "barra",
  "musculos": [
   "trapézio",
   "dorsais",
   "costas médias"
  ],
  "fotos": [
   "Scapular_Pull-Up/0.jpg",
   "Scapular_Pull-Up/1.jpg"
  ],
  "instrucoesOriginais": [
   "Take a pronated grip on a pull-up bar.",
   "From a hanging position, raise yourself a few inches without using your arms. Do this by depressing your shoulder girdle in a reverse shrugging motion.",
   "Pause at the completion of the movement, and then slowly return to the starting position before performing more repetitions."
  ]
 },
 {
  "id": "Scissor_Kick",
  "nome": "Tesoura de pernas",
  "aliases": [
   "Scissor Kick"
  ],
  "grupo": "mobilidade",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "abdômen"
  ],
  "fotos": [
   "Scissor_Kick/0.jpg",
   "Scissor_Kick/1.jpg"
  ],
  "instrucoesOriginais": [
   "To begin, lie down with your back pressed against the floor or on an exercise mat (optional). Your arms should be fully extended to the sides with your palms facing down. Note: The arms should be stationary the entire time.",
   "With a slight bend at the knees, lift your legs up so that your heels are about 6 inches off the ground. This is the starting position.",
   "Now lift your left leg up to about a 45 degree angle while your right leg is lowered until the heel is about 2-3 inches from the ground.",
   "Switch movements by raising your right leg up and lowering your left leg. Remember to breathe while performing this exercise.",
   "Repeat for the recommended amount of repetitions."
  ]
 },
 {
  "id": "Seated_Floor_Hamstring_Stretch",
  "nome": "Alongamento posterior sentado",
  "aliases": [
   "Seated Floor Hamstring Stretch"
  ],
  "grupo": "mobilidade",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "posteriores da coxa",
   "panturrilhas"
  ],
  "fotos": [
   "Seated_Floor_Hamstring_Stretch/0.jpg",
   "Seated_Floor_Hamstring_Stretch/1.jpg"
  ],
  "instrucoesOriginais": [
   "Sit on a mat with your right leg extended in front of you and your left leg bent with your foot against your right inner thigh.",
   "Lean forward from your hips and reach for your ankle until you feel a stretch in your hamstring. Hold for 15 seconds, then repeat for your other side."
  ]
 },
 {
  "id": "Shoulder_Circles",
  "nome": "Círculos de ombros",
  "aliases": [
   "Shoulder Circles"
  ],
  "grupo": "mobilidade",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "ombros",
   "trapézio"
  ],
  "fotos": [
   "Shoulder_Circles/0.jpg",
   "Shoulder_Circles/1.jpg"
  ],
  "instrucoesOriginais": [
   "With shoulders relaxed and arms resting loosely at your sides (or in your lap if you're seated), gently roll your shoulders forward, up, back, and down.",
   "Reverse direction. You can do this exercise alternating shoulders or both at the same time."
  ]
 },
 {
  "id": "Shoulder_Stretch",
  "nome": "Alongamento de ombros",
  "aliases": [
   "Shoulder Stretch"
  ],
  "grupo": "mobilidade",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "ombros"
  ],
  "fotos": [
   "Shoulder_Stretch/0.jpg",
   "Shoulder_Stretch/1.jpg"
  ],
  "instrucoesOriginais": [
   "Reach your left arm across your body and hold it straight."
  ]
 },
 {
  "id": "Side_Bridge",
  "nome": "Prancha lateral",
  "aliases": [
   "Side Bridge"
  ],
  "grupo": "core",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "abdômen",
   "ombros"
  ],
  "fotos": [
   "Side_Bridge/0.jpg",
   "Side_Bridge/1.jpg"
  ],
  "instrucoesOriginais": []
 },
 {
  "id": "Side_Jackknife",
  "nome": "Canivete lateral",
  "aliases": [
   "Side Jackknife"
  ],
  "grupo": "core",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "abdômen"
  ],
  "fotos": [
   "Side_Jackknife/0.jpg",
   "Side_Jackknife/1.jpg"
  ],
  "instrucoesOriginais": []
 },
 {
  "id": "Side_Leg_Raises",
  "nome": "Elevação lateral de perna",
  "aliases": [
   "Side Leg Raises"
  ],
  "grupo": "mobilidade",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "adutores"
  ],
  "fotos": [
   "Side_Leg_Raises/0.jpg",
   "Side_Leg_Raises/1.jpg"
  ],
  "instrucoesOriginais": [
   "Stand next to a chair, which you may hold onto as a support. Stand on one leg. This will be your starting position.",
   "Keeping your leg straight, raise it as far out to the side as possible, and swing it back down, allowing it to cross the opposite leg.",
   "Repeat this swinging motion 5-10 times, increasing the range of motion as you do so."
  ]
 },
 {
  "id": "Single-Arm_Push-Up",
  "nome": "Flexão unilateral",
  "aliases": [
   "Single-Arm Push-Up"
  ],
  "grupo": "empurrada",
  "nivel": "intermediário",
  "equipamento": "nenhum",
  "musculos": [
   "peitoral",
   "ombros",
   "tríceps"
  ],
  "fotos": [
   "Single-Arm_Push-Up/0.jpg",
   "Single-Arm_Push-Up/1.jpg"
  ],
  "instrucoesOriginais": [
   "Begin laying prone on the ground. Move yourself into a position supporting your weight on your toes and one arm. Your working arm should be placed directly under the shoulder, fully extended. Your legs should be extended, and for this movement you may need a wider base, placing your feet further apart than in a normal push-up.",
   "Maintain good posture, and place your free hand behind your back. This will be your starting position.",
   "Lower yourself by allowing the elbow to flex until you touch the ground.",
   "Descend slowly, and reverse direction be extending the arm to return to the starting position."
  ]
 },
 {
  "id": "Single_Leg_Glute_Bridge",
  "nome": "Ponte unilateral",
  "aliases": [
   "Single Leg Glute Bridge"
  ],
  "grupo": "core",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "glúteos",
   "posteriores da coxa"
  ],
  "fotos": [
   "Single_Leg_Glute_Bridge/0.jpg",
   "Single_Leg_Glute_Bridge/1.jpg"
  ],
  "instrucoesOriginais": [
   "Lay on the floor with your feet flat and knees bent.",
   "Raise one leg off of the ground, pulling the knee to your chest. This will be your starting position.",
   "Execute the movement by driving through the heel, extending your hip upward and raising your glutes off of the ground.",
   "Extend as far as possible, pause and then return to the starting position."
  ]
 },
 {
  "id": "Sit-Up",
  "nome": "Abdominal completo",
  "aliases": [
   "Sit-Up"
  ],
  "grupo": "core",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "abdômen"
  ],
  "fotos": [
   "Sit-Up/0.jpg",
   "Sit-Up/1.jpg"
  ],
  "instrucoesOriginais": [
   "Lie down on the floor placing your feet either under something that will not move or by having a partner hold them. Your legs should be bent at the knees.",
   "Place your hands behind your head and lock them together by clasping your fingers. This is the starting position.",
   "Elevate your upper body so that it creates an imaginary V-shape with your thighs. Breathe out when performing this part of the exercise.",
   "Once you feel the contraction for a second, lower your upper body back down to the starting position while inhaling.",
   "Repeat for the recommended amount of repetitions."
  ]
 },
 {
  "id": "Sit_Squats",
  "nome": "Agachamento até o banco",
  "aliases": [
   "Sit Squats"
  ],
  "grupo": "mobilidade",
  "nivel": "iniciante",
  "equipamento": "banco",
  "musculos": [
   "quadríceps",
   "abdutores",
   "glúteos",
   "posteriores da coxa"
  ],
  "fotos": [
   "Sit_Squats/0.jpg",
   "Sit_Squats/1.jpg"
  ],
  "instrucoesOriginais": [
   "Stand with your feet shoulder width apart. This will be your starting position.",
   "Begin the movement by flexing your knees and hips, sitting back with your hips.",
   "Continue until you have squatted a portion of the way down, but are above parallel, and quickly reverse the motion until you return to the starting position. Repeat for 5-10 repetitions."
  ]
 },
 {
  "id": "Spider_Crawl",
  "nome": "Caminhada aranha",
  "aliases": [
   "Spider Crawl"
  ],
  "grupo": "core",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "abdômen",
   "peitoral",
   "ombros",
   "tríceps"
  ],
  "fotos": [
   "Spider_Crawl/0.jpg",
   "Spider_Crawl/1.jpg"
  ],
  "instrucoesOriginais": [
   "Begin in a prone position on the floor. Support your weight on your hands and toes, with your feet together and your body straight. Your arms should be bent to 90 degrees. This will be your starting position.",
   "Initiate the movement by raising one foot off of the ground. Externally rotate the leg and bring the knee toward your elbow, as far forward as possible.",
   "Return this leg to the starting position and repeat on the opposite side."
  ]
 },
 {
  "id": "Split_Jump",
  "nome": "Avanço com salto",
  "aliases": [
   "Split Jump"
  ],
  "grupo": "pernas",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "quadríceps",
   "panturrilhas",
   "glúteos",
   "posteriores da coxa"
  ],
  "fotos": [
   "Split_Jump/0.jpg",
   "Split_Jump/1.jpg"
  ],
  "instrucoesOriginais": [
   "Assume a lunge stance position with one foot forward with the knee bent, and the rear knee nearly touching the ground.",
   "Ensure that the front knee is over the midline of the foot.",
   "Extending through both legs, jump as high as possible, swinging your arms to gain lift.",
   "As you jump, bring your feet together, and move them back to their initial positions as you land.",
   "Absorb the impact by reverting back to the starting position."
  ]
 },
 {
  "id": "Split_Squats",
  "nome": "Agachamento dividido",
  "aliases": [
   "Split Squats"
  ],
  "grupo": "mobilidade",
  "nivel": "intermediário",
  "equipamento": "nenhum",
  "musculos": [
   "posteriores da coxa",
   "panturrilhas",
   "glúteos",
   "quadríceps"
  ],
  "fotos": [
   "Split_Squats/0.jpg",
   "Split_Squats/1.jpg"
  ],
  "instrucoesOriginais": [
   "Being in a standing position. Jump into a split leg position, with one leg forward and one leg back, flexing the knees and lowering your hips slightly as you do so.",
   "As you descend, immediately reverse direction, standing back up and jumping, reversing the position of your legs. Repeat 5-10 times on each leg."
  ]
 },
 {
  "id": "Standing_Hip_Circles",
  "nome": "Círculos de quadril em pé",
  "aliases": [
   "Standing Hip Circles"
  ],
  "grupo": "mobilidade",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "abdutores",
   "adutores"
  ],
  "fotos": [
   "Standing_Hip_Circles/0.jpg",
   "Standing_Hip_Circles/1.jpg"
  ],
  "instrucoesOriginais": [
   "Begin standing on one leg, holding to a vertical support.",
   "Raise the unsupported knee to 90 degrees. This will be your starting position.",
   "Open the hip as far as possible, attempting to make a big circle with your knee.",
   "Perform this movement slowly for a number of repetitions, and repeat on the other side."
  ]
 },
 {
  "id": "Standing_Hip_Flexors",
  "nome": "Mobilidade de flexores em pé",
  "aliases": [
   "Standing Hip Flexors"
  ],
  "grupo": "mobilidade",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "quadríceps"
  ],
  "fotos": [
   "Standing_Hip_Flexors/0.jpg",
   "Standing_Hip_Flexors/1.jpg"
  ],
  "instrucoesOriginais": [
   "Stand up straight with the spine vertical, the left foot slightly in front of the right.",
   "Bend both knees and lift the back heel off the floor as you press the right hip forward. You can't get a thorough, deep stretch in this position, however, because it's hard to relax the hip flexor and stand on it at the same time. Switch sides."
  ]
 },
 {
  "id": "Standing_Lateral_Stretch",
  "nome": "Alongamento lateral em pé",
  "aliases": [
   "Standing Lateral Stretch"
  ],
  "grupo": "mobilidade",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "abdômen"
  ],
  "fotos": [
   "Standing_Lateral_Stretch/0.jpg",
   "Standing_Lateral_Stretch/1.jpg"
  ],
  "instrucoesOriginais": [
   "Take a slightly wider than hip distance stance with your knees slightly bent.",
   "Place your right hand on your right hip to support the spine.",
   "Raise your left arm in a vertical line and place your left hand behind your head. Keep it there as you incline your torso to the right.",
   "Keep your weight evenly distributed between both legs (don't lean into your left hip). Switch sides."
  ]
 },
 {
  "id": "Standing_Soleus_And_Achilles_Stretch",
  "nome": "Alongamento de sóleo e Aquiles",
  "aliases": [
   "Standing Soleus And Achilles Stretch"
  ],
  "grupo": "mobilidade",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "panturrilhas"
  ],
  "fotos": [
   "Standing_Soleus_And_Achilles_Stretch/0.jpg",
   "Standing_Soleus_And_Achilles_Stretch/1.jpg"
  ],
  "instrucoesOriginais": [
   "Stand with your feet hip-distance apart, one foot slightly in front of the other.",
   "Bend both knees, keeping your back heel on the floor. Switch sides."
  ]
 },
 {
  "id": "Step-up_with_Knee_Raise",
  "nome": "Subida no banco com joelho elevado",
  "aliases": [
   "Step-up with Knee Raise"
  ],
  "grupo": "pernas",
  "nivel": "iniciante",
  "equipamento": "banco",
  "musculos": [
   "glúteos",
   "posteriores da coxa",
   "quadríceps"
  ],
  "fotos": [
   "Step-up_with_Knee_Raise/0.jpg",
   "Step-up_with_Knee_Raise/1.jpg"
  ],
  "instrucoesOriginais": [
   "Stand facing a box or bench of an appropriate height with your feet together. This will be your starting position.",
   "Begin the movement by stepping up, putting your left foot on the top of the bench. Extend through the hip and knee of your front leg to stand up on the box. As you stand on the box with your left leg, flex your right knee and hip, bringing your knee as high as you can.",
   "Reverse this motion to step down off the box, and then repeat the sequence on the opposite leg."
  ]
 },
 {
  "id": "Superman",
  "nome": "Superman",
  "aliases": [
   "Superman"
  ],
  "grupo": "mobilidade",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "lombar",
   "glúteos",
   "posteriores da coxa"
  ],
  "fotos": [
   "Superman/0.jpg",
   "Superman/1.jpg"
  ],
  "instrucoesOriginais": [
   "To begin, lie straight and face down on the floor or exercise mat. Your arms should be fully extended in front of you. This is the starting position.",
   "Simultaneously raise your arms, legs, and chest off of the floor and hold this contraction for 2 seconds. Tip: Squeeze your lower back to get the best results from this exercise. Remember to exhale during this movement. Note: When holding the contracted position, you should look like superman when he is flying.",
   "Slowly begin to lower your arms, legs and chest back down to the starting position while inhaling.",
   "Repeat for the recommended amount of repetitions prescribed in your program."
  ]
 },
 {
  "id": "Toe_Touchers",
  "nome": "Toque nos pés",
  "aliases": [
   "Toe Touchers"
  ],
  "grupo": "mobilidade",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "abdômen"
  ],
  "fotos": [
   "Toe_Touchers/0.jpg",
   "Toe_Touchers/1.jpg"
  ],
  "instrucoesOriginais": [
   "To begin, lie down on the floor or an exercise mat with your back pressed against the floor. Your arms should be lying across your sides with the palms facing down.",
   "Your legs should be touching each other. Slowly elevate your legs up in the air until they are almost perpendicular to the floor with a slight bend at the knees. Your feet should be parallel to the floor.",
   "Move your arms so that they are fully extended at a 45 degree angle from the floor. This is the starting position.",
   "While keeping your lower back pressed against the floor, slowly lift your torso and use your hands to try and touch your toes. Remember to exhale while perform this part of the exercise.",
   "Slowly begin to lower your torso and arms back down to the starting position while inhaling. Remember to keep your arms straight out pointing towards your toes.",
   "Repeat for the recommended amount of repetitions."
  ]
 },
 {
  "id": "Triceps_Stretch",
  "nome": "Alongamento de tríceps",
  "aliases": [
   "Triceps Stretch"
  ],
  "grupo": "mobilidade",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "tríceps",
   "dorsais"
  ],
  "fotos": [
   "Triceps_Stretch/0.jpg",
   "Triceps_Stretch/1.jpg"
  ],
  "instrucoesOriginais": [
   "Reach your hand behind your head, grasp your elbow and gently pull. Hold for 10 to 20 seconds, then switch sides."
  ]
 },
 {
  "id": "Tuck_Crunch",
  "nome": "Abdominal agrupado",
  "aliases": [
   "Tuck Crunch"
  ],
  "grupo": "core",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "abdômen"
  ],
  "fotos": [
   "Tuck_Crunch/0.jpg",
   "Tuck_Crunch/1.jpg"
  ],
  "instrucoesOriginais": [
   "To begin, lie down on the floor or an exercise mat with your back pressed against the floor. Your arms should be lying across your sides with the palms facing down.",
   "Your legs should be crossed by wrapping one ankle around the other. Slowly elevate your legs up in the air until your thighs are perpendicular to the floor with a slight bend at the knees. Note: Your knees and toes should be parallel to the floor as opposed to the thighs.",
   "Move your arms from the floor and cross them so they are resting on your chest. This is the starting position.",
   "While keeping your lower back pressed against the floor, slowly lift your torso. Remember to exhale while perform this part of the exercise.",
   "Slowly begin to lower your torso back down to the starting position while inhaling.",
   "Repeat for the recommended amount of repetitions."
  ]
 },
 {
  "id": "Upper_Back_Stretch",
  "nome": "Alongamento de costas superiores",
  "aliases": [
   "Upper Back Stretch"
  ],
  "grupo": "mobilidade",
  "nivel": "iniciante",
  "equipamento": "nenhum",
  "musculos": [
   "costas médias",
   "costas médias"
  ],
  "fotos": [
   "Upper_Back_Stretch/0.jpg",
   "Upper_Back_Stretch/1.jpg"
  ],
  "instrucoesOriginais": [
   "Clasp fingers together with your thumbs pointing down, round your shoulders as you reach your hands forward."
  ]
 }
];
