"""Shared facts and selected evidence for the five versions. Asterisks indicate emphasis."""

NAME = 'Manvith Reddy Dayam'
EMAIL = 'md1649@g.rit.edu'
PHONE = '+1 (904) 497-0999'
SITE = 'https://manvith.space'
GH = 'https://github.com/ukn0wdawae'
LINKEDIN = 'https://www.linkedin.com/in/manvith-reddy-dayam-380581242/'
DETAIL = SITE + '/projects/detail/'
CONTACT = [
    [('Rochester, NY (Open to Relocation)', None), (PHONE, 'tel:+19044970999'), (EMAIL, 'mailto:' + EMAIL)],
    [('linkedin.com/in/manvith-reddy-dayam-380581242', LINKEDIN), ('github.com/ukn0wdawae', GH), ('manvith.space', SITE)],
]
EDUCATION = [
    ('Rochester Institute of Technology (RIT)', 'Master of Science in Computer Science', 'Jan 2024 – Dec 2026 · Rochester, NY'),
    ('Shiv Nadar University', 'Bachelor of Engineering in Mechanical Engineering', 'Aug 2019 – May 2023 · Greater Noida, India'),
]
EMPLOYER = 'SiMPore Inc.'
POSITION = 'Software & Electro-Mechanical Engineer Co-op'
LOCATION = 'Rochester, NY'
TENURE = 'Jan 2025 – Sep 2025'
CELL = ('Portfolio', DETAIL + 'openpnp-simpore')
QMS = ('Portfolio', DETAIL + 'qms-document-control')

ASSEMBLY = ('Cut assembly time for 100 units from *15 hours to 5 minutes* by retrofitting a LumenPnP pick-and-place machine to dispense UV adhesive, align silicon dies with machine vision and cure the bond on one gantry.', [CELL])
VISION = ('Developed an *OpenCV* pipeline to fit socket edges at subpixel resolution despite molding defects. Estimated die orientation with template matching and principal component analysis, then mapped camera coordinates to the placement head.', [])
QUALITY = ('Isolated a supplier tolerance issue by comparing socket dimensions before placement with tool offsets and post-cure images. Linked the measurements to production lots, prompting a *change in housing suppliers*.', [])
SENSORS = ('Developed *ESP32 firmware in C/C++* to stream tank pressure and temperature over MQTT to a Raspberry Pi. Enabled production engineers to monitor gauges and actuate valves remotely, eliminating routine trips into the cleanroom.', [])
DOCS = ('Reduced document approval time by *60%* with a React and TypeScript interface for the quality management system. Routed revisions through reviewer and supervisor sign-off and tracked every decision by document version.', [QMS])
INTEGRATION = ('Integrated Google Docs and Drive through *OAuth* so engineers could revise controlled documents in place. Batched reads and writes over HTTP with tRPC and sent live approval notifications over WebSockets.', [])
SW_CELL = ('Automated microscope-guided assembly with *OpenCV and G-code*. Converted a spare stepper axis into an adhesive dispenser and synchronized it with silicon die placement and UV curing, cutting assembly time for 100 units from *15 hours to 5 minutes*.', [CELL])
TRACE = ('Instrumented four inspection points around placement and curing. Correlated *OpenCV* measurements of socket edges with tool offsets and lot IDs to trace recurring misalignment to incoming housings, prompting a supplier change.', [])
MOTION = ('Repurposed a nozzle rotation stepper as a linear syringe actuator. Wrote *G-code* macros for homing, priming, metered dispensing and plunger retraction to prevent drips, and tied UV curing to hardware safety interlocks.', [])

ROVER_LINKS = [('Portfolio', DETAIL + 'autonomous-ugv-coqui-survey')]
ROVER_INTRO = 'Built a *ROS 2* autonomy stack for a simulated six-wheel rover in Gazebo. Combined a five-microphone array, Nav2 path planning and pan-tilt camera control to locate and photograph calling frogs without GPS or a prior map.'
ACOUSTICS = 'Implemented *SRP-PHAT beamforming* and *MSAC triangulation* to reject false locations caused by overlapping calls. Across 16 forest simulations, *all 79 position estimates* fell within 0.8 m of a known frog location.'
ODOMETRY = 'Fused wheel encoder and IMU data in an *extended Kalman filter* and corrected drift by matching tree trunks across LiDAR scans. On the same 143 m drive, peak position error fell from *4.69 m with wheel odometry alone to 0.41 m*.'
MAPPING = 'Traced a backlog in the ROS 2 sensor queue to slow elevation map updates. Optimized the mapper and moved pose processing to a separate thread, cutting the maximum age of obstacle data from *27 seconds to under 250 ms* in follow-up tests.'
SURVEYS = 'Fused *SegFormer-B0* terrain labels with LiDAR to steer around water and mud. In paired simulations with six frogs per map, the rover located *all 24 frogs within 2 m* and returned to base on all four maps, up from two using geometry alone.'
SIM_VISION = ('Fine-tuned *SegFormer-B0* on 564 labeled Gazebo frames to distinguish water, mud and grass on level terrain. Deployed the model with TensorRT FP16, achieving *85.6% mean IoU* and 4.82 ms p95 inference latency on 111 validation frames.')
AI_SURVEYS = 'Projected terrain predictions onto a 5 cm LiDAR grid to steer Nav2 around water and mud. In paired trials with six frogs per map, the rover located *all 24 frogs within 2 m* and returned to base on all four maps, up from two using geometry alone.'
MISSIONS = 'Designed a *Python state machine* that selects new listening positions to improve triangulation, tracks unresolved calls across navigation failures and retries blocked camera approaches when a path opens.'
CPP_MAP = ('Implemented slope and step detection in *C++* for a rolling elevation grid and verified the output against a Python reference. Added a 10 Hz watchdog to stop motion on stale sensor data or rollover.')
REPAIR = 'Traced stalls to 4–9 cm curbs in terrain built for larger wheels. Rebuilt trail edges as ramps and corrected wheel and vegetation collisions, raising the pass rate on 24 scripted drives from *33% to 100%*.'
FIELD = 'Reproduced a rollover at a lake where the elevation map classified water as flat ground. Projected *SegFormer-B0* labels onto the LiDAR grid to block water crossings. On the next survey the rover returned to within *28 cm of its start*.'
HARNESS = 'Automated paired trials in isolated ROS 2 environments and scored detections against hidden frog locations. With vision enabled, the rover located *all 24 frogs within 2 m* and returned safely on all four maps, up from two using geometry alone.'


def rover(*points, intro=ROVER_INTRO):
    return ('Coquí Frog Survey UGV — Autonomous Navigation and 3D Acoustic Localization',
            '2026', ROVER_LINKS, intro, points)


LAB_INTRO = ('Designed a *Next.js, TypeScript and PostgreSQL* application for a diagnostic lab in Hyderabad. Integrated appointment scheduling, test orders, partial payments and multilingual PDF reports with separate access for patients, technicians and owners.')
CATALOG = ('Migrated legacy XML forms into a catalog of *377 tests and 448 biomarkers* with a Python importer. Verified numeric limits against source text and flagged 19 contradictory forms for staff review before use.')
LAB_TEST = ('Built a partial index for unpaid receipts and checked query plans with *EXPLAIN ANALYZE*. In a local benchmark with one million synthetic patients, eight workers completed 800 reads with *p95 latency below 21 ms* on all eight query paths.')
BILLING = ('Prevented duplicate charges with idempotent payment retries and version checks. Locked appointment capacity in *PostgreSQL* to prevent double booking. Verified concurrent writes and access controls in API and Playwright tests.')
OVERRIDES = ('Separated lab-specific prices and reference ranges from the imported catalog so staff edits survive repeat imports. Stored each report with its original reference ranges so later edits could never change an issued result.')
LAB_LINKS = [('Portfolio', DETAIL + 'vasavi-diagnostics')]


def lab(*points):
    return ('Vasavi Diagnostics — Lab Operations and Patient Portal', '2025', LAB_LINKS, LAB_INTRO, points)


NEWS_INTRO = ('Built a *FastAPI and React* application to compare how up to 20 publishers cover the same event. Matched related headlines across domains, displayed the sentences behind each prediction and collected reader corrections for retraining.')
NEWS_SCORE = ('Fine-tuned *DistilRoBERTa* to distinguish critical, neutral and favorable coverage. On 725 held-out NewsMTSC sentences, the transformer raised classification accuracy from *59% to 79%* over a TF-IDF logistic regression baseline.')
FEEDS = ('Implemented an *Apache Kafka* consumer for 15 RSS feeds and GDELT. Committed offsets only after model inference and database writes so workers could replay interrupted batches, and routed malformed events to a dead-letter queue.')
RELEASE = ('Automated model releases by checking accuracy on withheld reader corrections and rejecting updates that increased false alarms. Enabled the API to reload approved *ONNX* models within 10 seconds without restarting.')
FEEDBACK = ('Built a retraining pipeline that gives reader corrections five times the weight of ordinary examples and reserves a quarter for validation. Blocked model updates that introduced more false positives on real headlines.')


def news(*points):
    return ('PulseLens — Streaming News Analysis', '2024',
            [('Portfolio', DETAIL + 'news-classifier-kafka')], NEWS_INTRO, points)


OCR = ('Handwriting OCR — Character Segmentation and Recognition', '2025', [('Portfolio', DETAIL + 'handwriting-ocr')],
       'Developed an *OpenCV and PyTorch* pipeline for handwritten text on paper and chalkboards. Split touching characters along low-ink paths, merged detached strokes and normalized stroke width to accommodate a wide range of handwriting styles.',
       ['Trained a *residual CNN* on EMNIST Balanced with affine augmentation. After removing training and validation matches from the ByMerge test set, the CNN classified *88.2% of 97,308 characters* correctly, up from 85.5% for an MLP.',
        'Scored the complete OCR pipeline against hand-labeled locations and text in six full images. It *located and correctly classified 235 of 261 characters*, including 85 of 90 on a chalkboard.'])

ENGINE = ('C++20 Market Simulator — Concurrent Event Processing', '2026', [('Portfolio', DETAIL + 'trading-bot-cpp')],
          'Designed a single-writer event loop for market simulation. Isolated network I/O and SQLite writes on dedicated threads so the decision loop runs without locks or heap allocation. Halted trading on failed ledger writes to preserve the audit trail.',
          ['Implemented bounded *lock-free ring buffers* with atomic producer and consumer indices on separate cache lines to avoid false sharing. Verified concurrency and memory safety with ThreadSanitizer, AddressSanitizer and UBSan.',
           'Benchmarked the engine with synthetic market events on a Ryzen 7 5800H. One thread sustained *13.8 million events per second* with *0.53 µs p99* latency from event to decision, measured separately from disk persistence.'])
BATCH = ('Automated Batch Mixer and Conveyor Control', '2021', [('Portfolio', DETAIL + 'y-automatic-sweetdhokla-maker')],
         'Designed an *Arduino Mega* prototype for a food production line that weighs ingredients, mixes batter and transfers filled molds into a timed steam chamber. Coordinated the mixer, conveyor and servo gate through a single controller.',
         ['Integrated a 5 kg load cell through an *HX711 amplifier* and stopped the mixer when the batch reached its target weight. Sent status messages over a serial connection to verify that the mixer stopped before tray transfer began.',
          'Converted ultrasonic echo times into conveyor position estimates. Controlled the conveyor through an *L298N driver* to align each tray with the servo gate and reverse the belt after a 30-minute steam cycle.'])
CFD = ('Hydrofoil Cavitation — Multiphase Flow Simulation', '2023', [('Portfolio', DETAIL + 'z-cd-nozzle-simulation')],
       'Modeled vapor formation around a hydrofoil in *ANSYS Fluent* to quantify how pressure affects the extent of cavitation. Coupled a two-phase mixture model with the Zwart–Gerber–Belamri model for evaporation and condensation.',
       ['Compared simulated pressure coefficients along both hydrofoil surfaces with published data. Mapped the vapor fraction along the suction surface to track cavity growth as the inlet pressure changed.',
        'Held the angle of attack at 12 degrees and varied the cavitation number from 2.3 to 0.28. The predicted cavity grew from *5 cm to 26 cm*, extending past the trailing edge into the wake.'])

GRAPH = ('*Retail recommendations* — Built a Neo4j recommendation engine with three teammates using 540,000 retail transaction lines. Cleaned invoices in pandas and wrote Cypher queries to rank products frequently purchased together.')
GALLERY = ('*Interactive engineering gallery* — Generated 206 parts across six machines in Three.js and WebGL. Sampled mesh vertices in world coordinates to place suspension wires directly on curved components and balance each assembly in an exploded view.')
FEA = ('*Finite element analysis* — Modeled a steel combination wrench in Abaqus using quadratic tetrahedral elements. Located peak von Mises stress where the curved neck meets the handle and maximum deflection at the jaw tip.')
BENCHMARK = 'Benchmarked SegFormer-B0 on 3,596 RUGD and RELLIS-3D images. On an RTX 3060 laptop GPU, TensorRT FP16 cut mean latency from *8.67 ms to 3.69 ms* while retaining 75.41% mean IoU versus 75.42% in PyTorch FP32.'

HOBBIES = '*LeetCode* (*300+ problems solved in C++*), C++ systems programming, and efficient perception and control for robotics.'
READING = [
    ('C++ Concurrency in Action', None),
    ('Operating Systems: Three Easy Pieces', None),
    ('Computer Networking', None),
    ('Principles of Database Management', None),
    ('Understanding Cryptography', 'https://www.cryptography-textbook.com/'),
    ('The Linux Command Line', None),
]


ROLES = {
    'AI_Computer_Vision': dict(
        summary='Developed *computer vision and sensor fusion* systems for precision assembly and autonomous navigation. Automated silicon die alignment at SiMPore and trained terrain segmentation models that let a rover distinguish open water from solid ground.',
        skills=[
            ('Languages & Libraries', '*Python, C++, SQL*, NumPy, SciPy, pandas, scikit-learn, Bash'),
            ('Deep Learning', '*PyTorch, torchvision*, TensorFlow, convolutional neural networks, vision transformers, transfer learning'),
            ('Computer Vision', '*OpenCV*, semantic segmentation, optical character recognition (OCR), camera calibration, pose estimation'),
            ('Inference & Deployment', '*TensorRT, ONNX Runtime*, CUDA, FP16 inference, INT8 quantization, FastAPI, Docker, Linux'),
            ('Robotics & Perception', '*ROS 2, Nav2*, Gazebo, LiDAR, RGB-D, sensor fusion, extended Kalman filters, point cloud processing'),
            ('Signal Processing', 'Frequency-domain beamforming, FFT, direction of arrival estimation, 3D triangulation, outlier rejection'),
        ],
        work=[ASSEMBLY, VISION, QUALITY, DOCS],
        projects=[rover(ACOUSTICS, ODOMETRY, BENCHMARK, SIM_VISION, AI_SURVEYS), OCR,
                  news(NEWS_SCORE, 'Detected label leakage from headline capitalization in the clickbait dataset. Lowercased inputs during training and inference and retained *99.1% accuracy on 3,204 held-out headlines* without relying on capitalization.')],
        courses='Advanced Computer Vision, Machine Learning, Foundations of Artificial Intelligence, Algorithms, Distributed Systems',
    ),
    'Software_Data': dict(
        summary='Built *Python and TypeScript* applications for lab operations, manufacturing and news analysis. Designed PostgreSQL transactions to prevent duplicate charges and Kafka workers that recover interrupted jobs without losing pending articles.',
        skills=[
            ('Languages', '*Python, TypeScript, JavaScript, SQL*, C++, Java, Bash, Cypher'),
            ('Web Development', '*React, Next.js, Node.js*, Vite, TanStack Query, Tailwind CSS, HTML, CSS, Zod'),
            ('APIs & Services', '*FastAPI*, Flask, REST APIs, tRPC, WebSockets, OAuth, JWT, server-sent events, role-based access control'),
            ('Databases', '*PostgreSQL*, Neo4j, SQLite, Prisma, schema design, indexing, query optimization, transaction isolation'),
            ('Data Engineering', '*Apache Kafka*, pandas, NumPy, PySpark, ETL, stream processing, XML, data validation'),
            ('Infrastructure & Testing', 'Linux, Docker, Git, AWS S3, Vercel, pytest, Playwright, unit and integration testing'),
        ],
        work=[('Built the *React and TypeScript* front end for an ISO document control system. Modeled approval, revision and retirement as explicit states and gave each reviewer a queue of pending actions, reducing approval time by *60%*.', [QMS]),
              INTEGRATION, SW_CELL, SENSORS],
        projects=[lab(BILLING, LAB_TEST), rover(MAPPING, MISSIONS, ACOUSTICS, SURVEYS), news(FEEDS, RELEASE)],
        courses='Database System Implementation, Distributed Systems, Compiler Construction, Algorithms, Machine Learning, Computer Vision',
        project_highlight=(GRAPH, 'neo4j-product-recommender'),
    ),
    'Embedded_CPP': dict(
        summary='Developed *C and C++* software for embedded sensing, motor control and concurrent event processing. Built an ESP32 hub for remote monitoring and valve control and integrated vision-guided motion with UV curing on a precision assembly line.',
        skills=[
            ('Languages & Toolchain', '*C, C++17, C++20*, Python, Bash, Linux, GCC, CMake, CTest, Git'),
            ('Embedded Systems', '*ESP32, Arduino Mega, Raspberry Pi*, firmware, GPIO, serial communication, MQTT, sensor integration'),
            ('Motion Control', 'Stepper motors, servos, DC motor drivers, linear actuators, load cells, ultrasonic ranging, G-code'),
            ('Systems Programming', 'Multithreading, C++ atomics, memory ordering, lock-free queues, RAII, STL, preallocated buffers'),
            ('Robotics & DSP', '*ROS 2*, Nav2, Gazebo, OpenCV, LiDAR, IMU, Kalman filtering, beamforming, FFT'),
            ('Testing & Debugging', 'AddressSanitizer, ThreadSanitizer, UBSan, pytest, regression testing, performance profiling'),
        ],
        work=[SENSORS, MOTION,
              ('Integrated *OpenCV* die alignment with the gantry motion sequence. Calibrated camera-to-tool offsets and corrected lens distortion to reduce assembly time for 100 units from *15 hours to 5 minutes*.', [CELL]), DOCS],
        projects=[rover(CPP_MAP, MAPPING, ODOMETRY, ACOUSTICS, SURVEYS), ENGINE, BATCH],
        courses='Compiler Construction, Distributed Systems, Algorithms, Computer Vision, Database System Implementation',
    ),
    'Forward_Deployed': dict(
        summary='Turned lab and manufacturing workflows into *Python and TypeScript* applications. Migrated a diagnostic lab’s legacy test catalog and cut approval time by *60%* at SiMPore while keeping engineers in their existing Google Docs workflow.',
        skills=[
            ('Languages', '*Python, TypeScript, JavaScript, SQL*, C++, Bash, Cypher, HTML, CSS'),
            ('Application Development', '*React, Next.js, Node.js*, FastAPI, Flask, REST APIs, tRPC, WebSockets, OAuth, role-based access control'),
            ('Data Integration', '*PostgreSQL*, SQLite, Neo4j, pandas, ETL, XML, data modeling, schema validation, legacy data migration'),
            ('Deployment & Operations', '*Docker Compose*, Linux, Git, Vercel, AWS S3, Grafana, MQTT, application logging'),
            ('Machine Learning', 'PyTorch, OpenCV, ONNX Runtime, transformer fine-tuning, image segmentation, text classification'),
            ('Testing & Delivery', 'Workflow automation, root cause analysis, technical documentation, pytest, Playwright, API integration testing'),
        ],
        work=[('Translated the approval process for procedures and engineering changes into a *React and TypeScript* workflow. Routed rejected documents back to authors and exposed the full revision history for ISO quality reviews.', [QMS]),
              INTEGRATION, SW_CELL, TRACE],
        projects=[lab(CATALOG, OVERRIDES), rover(FIELD, ACOUSTICS, ODOMETRY, HARNESS),
                  news('Packaged the streaming pipeline with *Docker Compose* and built a local mode using SQLite. Developers can reproduce a disputed prediction on a laptop with the same inference code and no external message broker.', FEEDBACK)],
        courses='Distributed Systems, Database System Implementation, Machine Learning, Algorithms, Computer Vision',
        project_highlight=(GALLERY, 'suspended-anatomy'),
    ),
    'Manufacturing_Automation': dict(
        summary='Combined *mechanical design, machine vision and process control* to automate silicon die assembly at SiMPore. Developed part-specific dispensing recipes and used inline inspection data to distinguish tooling errors from supplier defects.',
        skills=[
            ('Process Engineering', '*OpenPnP, LumenPnP*, pick-and-place automation, adhesive dispensing, UV curing, process development'),
            ('Quality Engineering', 'Root cause analysis, statistical process control (SPC), design of experiments (DOE), lot traceability, ISO QMS'),
            ('Machine Vision', '*OpenCV*, fiducial registration, hand-eye calibration, distortion correction, subpixel edge detection'),
            ('Controls & Sensors', 'G-code, stepper motors, servos, linear actuators, load cells, ESP32, Arduino Mega, Raspberry Pi, MQTT'),
            ('Design & Analysis', 'CAD, fixture design, assembly modeling, *Abaqus* finite element analysis, *ANSYS Fluent* CFD, heat transfer'),
            ('Programming & Data', '*Python, C++, C*, SQL, NumPy, pandas, Grafana, Home Assistant, ROS 2, Gazebo, Linux, Git'),
        ],
        work=[ASSEMBLY,
              ('Converted the nozzle rotation axis into a metered syringe drive. Tuned *G-code* for nozzle standoff, dispense volume and plunger retraction to control adhesive spread and prevent drips between placements.', []),
              TRACE, SENSORS, ('Automated review routing, supervisor sign-off and revision tracking for standard operating procedures and engineering change notices, cutting document approval time by *60%*.', [QMS])],
        projects=[rover(REPAIR, 'Compared two depth camera ranges on a 30 m off-road drive. Shortening the range from 6 m to 2 m reduced the share of clear terrain flagged as blocked from *5.0% to 2.1%* while still detecting 92.6% of obstacles.', SURVEYS,
                  intro='Modeled a six-wheel survey rover in *ROS 2 and Gazebo*. Integrated five-microphone beamforming and 3D triangulation with LiDAR navigation and pan-tilt camera control to locate calling frogs without GPS or a prior map.'),
                  BATCH, CFD],
        courses='Computer Vision, Machine Learning, Distributed Systems, Algorithms, Database System Implementation',
        project_highlight=(FEA, 'z-modelling-fea-wrench'),
    ),
}
